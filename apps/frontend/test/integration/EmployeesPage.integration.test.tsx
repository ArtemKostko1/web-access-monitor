// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { MantineProvider } from '@mantine/core';
import { configureStore } from '@reduxjs/toolkit';
import { cleanup, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, expect, it, vi } from 'vitest';
import { baseApi } from '../../src/api/base-api';
import { EmployeesPage } from '../../src/pages/EmployeesPage/EmployeesPage';

afterEach(() => cleanup());
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

it('показывает сотрудников из API', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async (request: Request) =>
        new Response(
          JSON.stringify(
            new URL(request.url).pathname.endsWith('/departments')
              ? []
              : new URL(request.url).pathname.endsWith('/roles')
                ? [
                    { code: 'ADMIN', title: 'Администратор' },
                    { code: 'ANALYST', title: 'Аналитик' },
                    { code: 'EMPLOYEE', title: 'Сотрудник' },
                  ]
                : {
                    items: [
                      {
                        id: 1,
                        fullName: 'Иван Иванов',
                        username: 'ivan',
                        department: 'Отдел',
                        departmentId: 1,
                        role: 'ANALYST',
                        roleTitle: 'Аналитик',
                        blocked: false,
                        createdAt: '2026-01-01T00:00:00Z',
                      },
                    ],
                    total: 1,
                    page: 1,
                    pageSize: 20,
                    pages: 1,
                  },
          ),
          { headers: { 'Content-Type': 'application/json' } },
        ),
    ),
  );
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider>
        <EmployeesPage accessToken="token" />
      </MantineProvider>
    </Provider>,
  );
  expect(await screen.findByText('Иван Иванов')).toBeInTheDocument();
  expect(screen.getByText('Отдел')).toBeInTheDocument();
  expect(screen.getByRole('cell', { name: 'Аналитик' })).toBeInTheDocument();
  const { default: userEvent } = await import('@testing-library/user-event');
  const roleFilter = screen.getByRole('combobox', { name: 'Роль' });
  HTMLElement.prototype.scrollIntoView = vi.fn();
  roleFilter.focus();
  await userEvent.keyboard('{ArrowDown}{Enter}');
  await vi.waitFor(() => expect(roleFilter).toHaveValue('Администратор'));
  await vi.waitFor(() =>
    expect(
      vi
        .mocked(fetch)
        .mock.calls.some(
          ([request]) =>
            new URL((request as Request).url).searchParams.get('role') ===
            'ADMIN',
        ),
    ).toBe(true),
  );
});

it('передаёт пагинацию, сортировку и фильтры и сбрасывает страницу', async () => {
  const requests: URL[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      if (
        url.pathname.endsWith('/departments') ||
        url.pathname.endsWith('/roles')
      )
        return new Response('[]', {
          headers: { 'Content-Type': 'application/json' },
        });
      requests.push(url);
      return new Response(
        JSON.stringify({
          items: [],
          total: 40,
          page: Number(url.searchParams.get('page')),
          pageSize: 20,
          pages: 2,
        }),
        { headers: { 'Content-Type': 'application/json' } },
      );
    }),
  );
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
  const { unmount } = render(
    <Provider store={store}>
      <MantineProvider>
        <EmployeesPage accessToken="token" />
      </MantineProvider>
    </Provider>,
  );
  const { default: userEvent } = await import('@testing-library/user-event');
  const user = userEvent.setup();
  const pageTwo = await screen.findByRole('button', { name: '2' });
  await user.click(pageTwo);
  await vi.waitFor(() =>
    expect(requests.at(-1)?.searchParams.get('page')).toBe('2'),
  );
  await user.click(screen.getByRole('button', { name: /Логин/ }));
  await vi.waitFor(() => {
    expect(requests.at(-1)?.searchParams.get('sortBy')).toBe('username');
    expect(requests.at(-1)?.searchParams.get('page')).toBe('1');
  });
  await user.click(screen.getByRole('button', { name: /Логин/ }));
  await vi.waitFor(() =>
    expect(
      requests
        .filter((u) => u.pathname.endsWith('/users'))
        .at(-1)
        ?.searchParams.get('order'),
    ).toBe('desc'),
  );
  await user.click(screen.getByRole('button', { name: /Логин/ }));
  expect(
    screen.getByRole('columnheader', { name: 'Логин' }),
  ).not.toHaveAttribute('aria-sort');
  await user.type(screen.getByLabelText('ФИО'), 'Иван');
  await vi.waitFor(() => {
    expect(requests.at(-1)?.searchParams.get('fullName')).toBe('Иван');
    expect(requests.at(-1)?.searchParams.has('sortBy')).toBe(false);
    expect(requests.at(-1)?.searchParams.get('page')).toBe('1');
  });
  unmount();
});

it('выбирает подразделение из списка и фильтрует по идентификатору', async () => {
  const requests: URL[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      requests.push(url);
      const body = url.pathname.endsWith('/roles')
        ? []
        : url.pathname.endsWith('/departments')
          ? [
              { id: 7, name: 'Разработка' },
              { id: 9, name: 'Поддержка' },
            ]
          : { items: [], total: 0, page: 1, pageSize: 20, pages: 1 };
      return new Response(JSON.stringify(body), {
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  );
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (g) => g().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider>
        <EmployeesPage accessToken="token" />
      </MantineProvider>
    </Provider>,
  );
  const { default: userEvent } = await import('@testing-library/user-event');
  const user = userEvent.setup();
  const select = screen.getByRole('combobox', { name: 'Подразделение' });
  await vi.waitFor(() => expect(select).toBeEnabled());
  HTMLElement.prototype.scrollIntoView = vi.fn();
  select.focus();
  await user.keyboard('{ArrowDown}{Enter}');
  await vi.waitFor(() =>
    expect(
      requests
        .filter((u) => u.pathname.endsWith('/users'))
        .at(-1)
        ?.searchParams.get('departmentId'),
    ).toBe('7'),
  );
});

it('сохраняет страницу и фильтры при обновлении токена той же сессии', async () => {
  const { AppRouter } = await import('../../src/routes/AppRouter');
  const { MemoryRouter } = await import('react-router-dom');
  const { default: userEvent } = await import('@testing-library/user-event');
  const token = (suffix: string) =>
    `x.${btoa(JSON.stringify({ sid: 'same-session' }))}.${suffix}`;
  let releaseRole!: (response: Response) => void;
  let roles = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith('/auth/me')) {
        if (++roles > 1)
          return new Promise<Response>((resolve) => {
            releaseRole = resolve;
          });
        return new Response(JSON.stringify({ role: 'ADMIN' }), {
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const body =
        path.endsWith('/departments') || path.endsWith('/roles')
          ? []
          : { items: [], total: 0, page: 1, pageSize: 20, pages: 1 };
      return new Response(JSON.stringify(body), {
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  );
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (g) => g().concat(baseApi.middleware),
  });
  const props = {
    checking: false,
    authenticated: true,
    mustChangePassword: false,
    unavailable: false,
    inactive: false,
    loggingOut: false,
    onPasswordChanged: vi.fn(),
    onLogin: vi.fn(),
    onLogout: vi.fn(),
    onRetry: vi.fn(),
    onHome: vi.fn(),
  };
  const view = (accessToken: string) => (
    <Provider store={store}>
      <MantineProvider>
        <MemoryRouter initialEntries={['/employees']}>
          <AppRouter {...props} accessToken={accessToken} />
        </MemoryRouter>
      </MantineProvider>
    </Provider>
  );
  const { rerender } = render(view(token('one')));
  const name = await screen.findByLabelText('ФИО');
  await userEvent.type(name, 'Иван');
  rerender(view(token('two')));
  await vi.waitFor(() => expect(releaseRole).toBeDefined());
  expect(screen.getByLabelText('ФИО')).toBe(name);
  expect(name).toHaveValue('Иван');
  releaseRole(
    new Response(JSON.stringify({ role: 'ADMIN' }), {
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  const otherSession = `x.${btoa(JSON.stringify({ sid: 'another-session' }))}.three`;
  rerender(view(otherSession));
  await vi.waitFor(() => expect(roles).toBe(3));
  expect(screen.queryByLabelText('ФИО')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Проверка роли')).toBeInTheDocument();
  releaseRole(
    new Response(JSON.stringify({ role: 'EMPLOYEE' }), {
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  await screen.findByRole('heading', { name: 'Нет доступных разделов' });
});
it('пустая таблица сотрудников не сообщает об ошибке загрузки', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async (request: Request) =>
        new Response(
          JSON.stringify(
            new URL(request.url).pathname.endsWith('/users')
              ? { items: [], total: 0, page: 1, pageSize: 20, pages: 1 }
              : [],
          ),
          { headers: { 'Content-Type': 'application/json' } },
        ),
    ),
  );
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider>
        <EmployeesPage accessToken="token" />
      </MantineProvider>
    </Provider>,
  );
  await vi.waitFor(() =>
    expect(
      Object.values(store.getState().api.queries).filter(
        (entry) => entry?.status === 'fulfilled',
      ),
    ).toHaveLength(3),
  );
  expect(screen.getByText('Всего: 0')).toBeInTheDocument();
  expect(await screen.findByText('Данные отсутствуют')).toBeVisible();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
it('выбирает число сотрудников в футере и отправляет размер с первой страницей', async () => {
  const requests: URL[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      if (
        url.pathname.endsWith('/departments') ||
        url.pathname.endsWith('/roles')
      )
        return Response.json([]);
      requests.push(url);
      return Response.json({
        items: [],
        total: 100,
        page: Number(url.searchParams.get('page')),
        pageSize: Number(url.searchParams.get('pageSize')),
        pages: Math.max(
          1,
          Math.ceil(100 / Number(url.searchParams.get('pageSize'))),
        ),
      });
    }),
  );
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider>
        <EmployeesPage accessToken="token" />
      </MantineProvider>
    </Provider>,
  );
  const { default: userEvent } = await import('@testing-library/user-event');
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: '2' }));
  await vi.waitFor(() =>
    expect(requests.at(-1)?.searchParams.get('page')).toBe('2'),
  );
  const selector = screen.getByLabelText('На странице');
  expect(selector.closest('footer')).not.toBeNull();
  expect(selector).toHaveValue('15');
  const scroll = screen.getByRole('table').parentElement!;
  scroll.scrollTop = 100;
  await user.selectOptions(selector, '25');
  expect(scroll.scrollTop).toBe(0);
  await vi.waitFor(() => {
    expect(requests.at(-1)?.searchParams.get('pageSize')).toBe('25');
    expect(requests.at(-1)?.searchParams.get('page')).toBe('1');
  });
});

it('пустая таблица не выводит ошибки справочников рядом с фильтрами', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) =>
      new URL(request.url).pathname.endsWith('/users')
        ? Response.json({
            items: [],
            total: 0,
            page: 1,
            pageSize: 15,
            pages: 1,
          })
        : new Response(null, { status: 503 }),
    ),
  );
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider>
        <EmployeesPage accessToken="token" />
      </MantineProvider>
    </Provider>,
  );
  expect(await screen.findByText('Данные отсутствуют')).toBeVisible();
  expect(
    await screen.findByText('Повторить загрузку подразделений'),
  ).toBeVisible();
  expect(screen.queryAllByText(/Не удалось загрузить/)).toHaveLength(0);
});

it('использует серверное число страниц и показывает свою строку первой на следующих страницах', async () => {
  const self = {
    id: 11,
    fullName: 'Яснов Админ',
    username: 'self_admin',
    department: 'Отдел',
    departmentId: 1,
    role: 'ADMIN',
    roleTitle: 'Администратор',
    blocked: false,
    createdAt: '2026-01-01T00:00:00Z',
  };
  const other = {
    ...self,
    id: 22,
    fullName: 'Абрамов Иван',
    username: 'other_user',
    role: 'EMPLOYEE',
    roleTitle: 'Сотрудник',
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      const path = url.pathname;
      if (path.endsWith('/auth/me'))
        return Response.json({ id: 11, role: 'ADMIN' });
      if (path.endsWith('/departments') || path.endsWith('/roles'))
        return Response.json([]);
      const page = Number(url.searchParams.get('page') ?? 1);
      return Response.json({
        items: page === 1 ? [self, other] : [self, other],
        total: 30,
        page,
        pageSize: 15,
        pages: 3,
      });
    }),
  );
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider>
        <EmployeesPage accessToken="token" role="ADMIN" />
      </MantineProvider>
    </Provider>,
  );
  const { default: userEvent } = await import('@testing-library/user-event');
  const user = userEvent.setup();
  await screen.findByText('Яснов Админ');
  expect(screen.getByRole('button', { name: '3' })).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: '2' }));
  await vi.waitFor(() => {
    const rows = screen.getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Яснов Админ');
    expect(rows[2]).toHaveTextContent('Абрамов Иван');
  });
  const rows = screen.getAllByRole('row');
  expect(
    rows[1].querySelector('button[aria-label="Заблокировать"]'),
  ).toBeNull();
  expect(
    rows[2].querySelector('button[aria-label="Заблокировать"]'),
  ).not.toBeNull();
});
