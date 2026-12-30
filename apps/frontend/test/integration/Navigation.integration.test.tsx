// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { MantineProvider } from '@mantine/core';
import { configureStore } from '@reduxjs/toolkit';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../../src/app/App';
import { baseApi } from '../../src/api/base-api';

Object.defineProperty(window, 'matchMedia', {
  value: () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }),
  writable: true,
});
function showApp(reload?: () => void) {
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider>
        <App reload={reload} />
      </MantineProvider>
    </Provider>,
  );
  return store;
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

const reportsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    reports: builder.query<unknown, void>({ query: () => 'reports' }),
  }),
});

it('открывает страницу ошибки при потере связи во время запроса данных', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      if (new URL(request.url).pathname.endsWith('/refresh'))
        return new Response(JSON.stringify({ accessToken: 'token' }), {
          headers: { 'Content-Type': 'application/json' },
        });
      if (new URL(request.url).pathname.endsWith('/auth/me'))
        return new Response(JSON.stringify({ role: 'EMPLOYEE' }), {
          headers: { 'Content-Type': 'application/json' },
        });
      throw new TypeError('network');
    }),
  );
  const store = showApp();
  await screen.findByRole('heading', { name: 'Нет доступных разделов' });
  await store.dispatch(reportsApi.endpoints.reports.initiate());
  await screen.findByRole('button', { name: 'Повторить' });
  await vi.waitFor(() =>
    expect(window.location.pathname).toBe('/server-error'),
  );
});

it('после входа открывает главную для неизвестного внутреннего адреса', async () => {
  window.history.replaceState(null, '', '/reports');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) =>
      new URL(request.url).pathname.endsWith('/login')
        ? new Response(JSON.stringify({ accessToken: 'token' }), {
            headers: { 'Content-Type': 'application/json' },
          })
        : new URL(request.url).pathname.endsWith('/auth/me')
          ? new Response(JSON.stringify({ role: 'EMPLOYEE' }), {
              headers: { 'Content-Type': 'application/json' },
            })
          : new Response(null, { status: 401 }),
    ),
  );
  showApp();
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Имя пользователя'), 'admin');
  expect(window.location.pathname).toBe('/login');
  await user.type(screen.getByLabelText('Пароль'), 'secret');
  await user.click(screen.getByRole('button', { name: 'Войти' }));
  expect(
    await screen.findByRole('heading', { name: 'Нет доступных разделов' }),
  ).toBeInTheDocument();
  expect(window.location.pathname).toBe('/');
});

it('перенаправляет авторизованного посетителя со входа на главную после проверки', async () => {
  window.history.replaceState(null, '', '/login');
  let respond!: (response: Response) => void;
  vi.stubGlobal(
    'fetch',
    vi.fn((request: Request) =>
      new URL(request.url).pathname.endsWith('/auth/me')
        ? Promise.resolve(
            new Response(JSON.stringify({ role: 'EMPLOYEE' }), {
              headers: { 'Content-Type': 'application/json' },
            }),
          )
        : new Promise<Response>((resolve) => {
            respond = resolve;
          }),
    ),
  );
  showApp();
  expect(
    screen.queryByRole('heading', { name: 'Нет доступных разделов' }),
  ).not.toBeInTheDocument();
  await vi.waitFor(() => expect(respond).toBeDefined());
  respond(
    new Response(JSON.stringify({ accessToken: 'token' }), {
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  await screen.findByRole('heading', { name: 'Нет доступных разделов' });
  await vi.waitFor(() => expect(window.location.pathname).toBe('/'));
});

it.each([200, 401])(
  'после недоступности при новом запуске проверяет сессию (ответ %i)',
  async (status) => {
    window.history.replaceState(null, '', '/reports');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('network');
      }),
    );
    const reload = vi.fn();
    showApp(reload);
    await screen.findByText('Не удалось связаться с сервером');
    expect(
      screen.getByRole('button', { name: 'Повторить' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Вход' }),
    ).not.toBeInTheDocument();
    await vi.waitFor(() =>
      expect(window.location.pathname).toBe('/server-error'),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(reload).toHaveBeenCalledOnce();
    cleanup();
    let respond!: (response: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn((request: Request) =>
        new URL(request.url).pathname.endsWith('/auth/me')
          ? Promise.resolve(
              new Response(JSON.stringify({ role: 'EMPLOYEE' }), {
                headers: { 'Content-Type': 'application/json' },
              }),
            )
          : new Promise<Response>((resolve) => {
              respond = resolve;
            }),
      ),
    );
    showApp();
    expect(
      screen.queryByRole('heading', { name: 'Вход' }),
    ).not.toBeInTheDocument();
    await vi.waitFor(() => expect(respond).toBeDefined());
    respond(
      status === 200
        ? new Response(JSON.stringify({ accessToken: 'token' }), {
            headers: { 'Content-Type': 'application/json' },
          })
        : new Response(null, { status: 401 }),
    );
    await screen.findByRole('heading', {
      name: status === 200 ? 'Нет доступных разделов' : 'Вход',
    });
    await vi.waitFor(() =>
      expect(window.location.pathname).toBe(status === 200 ? '/' : '/login'),
    );
  },
);

it('открывает мобильную навигацию и закрывает её после перехода', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      const body = path.endsWith('/auth/refresh')
        ? { accessToken: 'token' }
        : path.endsWith('/auth/me')
          ? { role: 'ADMIN' }
          : path.endsWith('/departments') || path.endsWith('/roles')
            ? []
            : { items: [], total: 0, page: 1, pageSize: 20 };
      return new Response(JSON.stringify(body), {
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  );
  showApp();
  await screen.findByRole('heading', { name: 'Сотрудники' });
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
  const dialog = await screen.findByRole('dialog', { name: 'Навигация' });
  await user.click(within(dialog).getByRole('link', { name: 'Сотрудники' }));
  await vi.waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: 'Навигация' }),
    ).not.toBeInTheDocument(),
  );
});

it.each(['EMPLOYEE', 'ADMIN', 'ANALYST'])(
  'ограничивает страницу и навигацию сотрудников по роли %s',
  async (role) => {
    window.history.replaceState(null, '', '/employees');
    const fetchMock = vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith('/refresh'))
        return new Response(
          JSON.stringify({ accessToken: 'token', mustChangePassword: false }),
          { headers: { 'Content-Type': 'application/json' } },
        );
      if (path.endsWith('/auth/me'))
        return new Response(JSON.stringify({ role }), {
          headers: { 'Content-Type': 'application/json' },
        });
      if (path.endsWith('/departments') || path.endsWith('/roles'))
        return new Response('[]', {
          headers: { 'Content-Type': 'application/json' },
        });
      if (path.endsWith('/users'))
        return new Response(
          JSON.stringify({ items: [], total: 0, page: 1, pageSize: 20 }),
          { headers: { 'Content-Type': 'application/json' } },
        );
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    showApp();
    if (role === 'EMPLOYEE') {
      await screen.findByRole('heading', { name: 'Нет доступных разделов' });
      for (const label of [
        'Сотрудники',
        'Подразделения',
        'Категории ресурсов',
        'Домены',
      ]) {
        expect(
          screen.queryByRole('link', { name: label }),
        ).not.toBeInTheDocument();
      }
      expect(
        fetchMock.mock.calls.some(([request]) =>
          new URL(request.url).pathname.endsWith('/users'),
        ),
      ).toBe(false);
    } else {
      await screen.findByRole('heading', { name: 'Сотрудники' });
      for (const label of [
        'Сотрудники',
        'Подразделения',
        'Категории ресурсов',
        'Домены',
      ]) {
        expect(
          screen.getByRole('link', { name: label }),
        ).toBeInTheDocument();
      }
    }
  },
);

it('после входа открывает сотрудников без вкладки Главная', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      const body = path.endsWith('/auth/refresh')
        ? { accessToken: 'token', mustChangePassword: false }
        : path.endsWith('/auth/me')
          ? { role: 'ADMIN' }
          : path.endsWith('/departments') || path.endsWith('/roles')
            ? []
            : { items: [], total: 0, page: 1, pageSize: 20 };
      return new Response(JSON.stringify(body), {
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  );
  showApp();
  expect(
    await screen.findByRole('heading', { name: 'Сотрудники' }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole('link', { name: 'Главная' }),
  ).not.toBeInTheDocument();
  expect(window.location.pathname).toBe('/employees');
});

it.each(['ADMIN', 'ANALYST', 'EMPLOYEE'])(
  'ограничивает прямой переход к подразделениям после восстановления сессии для роли %s',
  async (role) => {
    window.history.replaceState(null, '', '/departments');
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    const fetchMock = vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith('/refresh'))
        return new Response(JSON.stringify({ accessToken: 'token' }), {
          headers: { 'Content-Type': 'application/json' },
        });
      if (path.endsWith('/auth/me'))
        return new Response(JSON.stringify({ role }), {
          headers: { 'Content-Type': 'application/json' },
        });
      if (path.endsWith('/departments'))
        return new Response(JSON.stringify([{ id: 1, name: 'Разработка' }]), {
          headers: { 'Content-Type': 'application/json' },
        });
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);
    showApp();
    if (role === 'EMPLOYEE') {
      await screen.findByRole('heading', { name: 'Нет доступных разделов' });
      expect(
        screen.queryByRole('link', { name: 'Подразделения' }),
      ).not.toBeInTheDocument();
      expect(
        fetchMock.mock.calls.some(([request]) =>
          new URL(request.url).pathname.endsWith('/departments'),
        ),
      ).toBe(false);
    } else {
      expect(
        await screen.findByRole('heading', { name: 'Подразделения' }),
      ).toBeInTheDocument();
      expect(await screen.findByText('Разработка')).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'Подразделения' }),
      ).toBeInTheDocument();
    }
  },
);
