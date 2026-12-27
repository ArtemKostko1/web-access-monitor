// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { MantineProvider } from '@mantine/core';
import { configureStore } from '@reduxjs/toolkit';
import { cleanup, render, screen } from '@testing-library/react';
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
      throw new TypeError('network');
    }),
  );
  const store = showApp();
  await screen.findByRole('heading', { name: 'Главная' });
  await store.dispatch(reportsApi.endpoints.reports.initiate());
  await screen.findByRole('button', { name: 'Повторить' });
  await vi.waitFor(() =>
    expect(window.location.pathname).toBe('/server-error'),
  );
});

it('открывает вход для внутреннего адреса и главную после входа', async () => {
  window.history.replaceState(null, '', '/reports');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) =>
      new URL(request.url).pathname.endsWith('/login')
        ? new Response(JSON.stringify({ accessToken: 'token' }), {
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
  await screen.findByRole('heading', { name: 'Главная' });
  expect(window.location.pathname).toBe('/');
});

it('перенаправляет авторизованного посетителя со входа на главную после проверки', async () => {
  window.history.replaceState(null, '', '/login');
  let respond!: (response: Response) => void;
  vi.stubGlobal(
    'fetch',
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          respond = resolve;
        }),
    ),
  );
  showApp();
  expect(
    screen.queryByRole('heading', { name: 'Главная' }),
  ).not.toBeInTheDocument();
  await vi.waitFor(() => expect(respond).toBeDefined());
  respond(
    new Response(JSON.stringify({ accessToken: 'token' }), {
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  await screen.findByRole('heading', { name: 'Главная' });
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
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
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
      name: status === 200 ? 'Главная' : 'Вход',
    });
    await vi.waitFor(() =>
      expect(window.location.pathname).toBe(status === 200 ? '/' : '/login'),
    );
  },
);
