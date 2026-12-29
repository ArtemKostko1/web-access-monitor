// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { MantineProvider } from '@mantine/core';
import { configureStore } from '@reduxjs/toolkit';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Provider } from 'react-redux';
import { baseApi, SERVER_UNAVAILABLE } from '../../src/api/base-api';
import { EmployeesPage } from '../../src/pages/EmployeesPage/EmployeesPage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
beforeEach(() =>
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  ),
);
HTMLElement.prototype.scrollIntoView = vi.fn();

it('администратор открывает форму и видит ошибки обязательных полей', async () => {
  const fetchMock = vi.fn<(request: Request) => Promise<Response>>(
    async () =>
      new Response(JSON.stringify([]), {
        headers: { 'Content-Type': 'application/json' },
      }),
  );
  vi.stubGlobal('fetch', fetchMock);
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (g) => g().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider>
        <EmployeesPage accessToken="token" role="ADMIN" />
      </MantineProvider>
    </Provider>,
  );
  const header = screen
    .getByRole('heading', { name: 'Сотрудники' })
    .closest('header');
  expect(header).not.toBeNull();
  expect(
    within(header!).getByRole('button', { name: 'Добавить сотрудника' }),
  ).toBeInTheDocument();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Добавить сотрудника' }));
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByLabelText('ФИО')).toBeInTheDocument();
  expect(within(dialog).getByLabelText('Логин')).toBeInTheDocument();
  expect(within(dialog).getByLabelText('Подразделение')).toBeInTheDocument();
  expect(within(dialog).getByLabelText('Роль')).toBeInTheDocument();
  expect(within(dialog).queryByLabelText(/пароль/i)).not.toBeInTheDocument();
  await user.click(within(dialog).getByRole('button', { name: 'Создать' }));
  expect(within(dialog).getAllByText(/обязательн/i)).toHaveLength(4);
  expect(
    fetchMock.mock.calls.some(
      ([request]) => (request as Request).method === 'POST',
    ),
  ).toBe(false);
});

it('сохраняет данные при конфликте, затем создаёт сотрудника и обновляет список', async () => {
  let created = false;
  let attempts = 0;
  const unavailable = vi.fn();
  window.addEventListener(SERVER_UNAVAILABLE, unavailable);
  const bodies: unknown[] = [];
  const userQueries: URL[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      const path = url.pathname;
      if (request.method === 'GET' && path.endsWith('/users'))
        userQueries.push(url);
      if (request.method === 'POST') {
        bodies.push(await request.clone().json());
        if (++attempts === 1) throw new TypeError('Network error');
        if (attempts === 2)
          return new Response(
            JSON.stringify({ message: 'Подразделение не найдено' }),
            { status: 400, headers: { 'Content-Type': 'application/json' } },
          );
        if (attempts === 3)
          return new Response('{}', {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        if (attempts === 4)
          return new Response('{}', {
            status: 409,
            headers: { 'Content-Type': 'application/json' },
          });
        created = true;
        return new Response(
          JSON.stringify({
            id: 2,
            fullName: 'Иван Иванов',
            username: 'ivan',
            role: 'EMPLOYEE',
            blocked: false,
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      const body = path.endsWith('/departments')
        ? [{ id: 7, name: 'Разработка' }]
        : path.endsWith('/roles')
          ? [{ code: 'EMPLOYEE', title: 'Сотрудник' }]
          : {
              items:
                created && url.searchParams.get('usernameExact') !== 'ivan'
                  ? Array.from({ length: 20 }, (_, i) => ({
                      id: i + 10,
                      fullName: `Другой ${i}`,
                      username: `ivan${i}`,
                      departmentId: 7,
                      department: 'Разработка',
                      role: 'EMPLOYEE',
                      roleTitle: 'Сотрудник',
                      blocked: false,
                      createdAt: '2026-01-01T00:00:00Z',
                    }))
                  : created
                    ? [
                        {
                          id: 2,
                          fullName: 'Иван Иванов',
                          username: 'ivan',
                          departmentId: 7,
                          department: 'Разработка',
                          role: 'EMPLOYEE',
                          roleTitle: 'Сотрудник',
                          blocked: false,
                          createdAt: '2026-01-01T00:00:00Z',
                        },
                      ]
                    : [],
              total: created
                ? url.searchParams.get('usernameExact') === 'ivan'
                  ? 1
                  : 21
                : 0,
              page: 1,
              pageSize: 20,
            };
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
        <EmployeesPage accessToken="token" role="ADMIN" />
      </MantineProvider>
    </Provider>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Добавить сотрудника' }));
  const dialog = screen.getByRole('dialog');
  await user.type(within(dialog).getByLabelText('ФИО'), 'Иван Иванов');
  await user.type(within(dialog).getByLabelText('Логин'), 'ivan');
  const department = within(dialog).getByLabelText('Подразделение');
  await vi.waitFor(() => expect(department).toBeEnabled());
  department.focus();
  await user.keyboard('{ArrowDown}{Enter}');
  const role = within(dialog).getByLabelText('Роль');
  await vi.waitFor(() => expect(role).toBeEnabled());
  role.focus();
  await user.keyboard('{ArrowDown}{Enter}');
  await user.click(within(dialog).getByRole('button', { name: 'Создать' }));
  expect(
    await within(dialog).findByText(/Не удалось создать сотрудника/),
  ).toBeInTheDocument();
  expect(unavailable).not.toHaveBeenCalled();
  expect(within(dialog).getByLabelText('ФИО')).toHaveValue('Иван Иванов');
  await user.click(within(dialog).getByRole('button', { name: 'Создать' }));
  expect(
    await within(dialog).findByText('Подразделение не найдено'),
  ).toBeInTheDocument();
  await user.click(within(dialog).getByRole('button', { name: 'Создать' }));
  expect(
    await within(dialog).findByText(/Не удалось создать сотрудника/),
  ).toBeInTheDocument();
  expect(within(dialog).getByLabelText('ФИО')).toHaveValue('Иван Иванов');
  await user.click(within(dialog).getByRole('button', { name: 'Создать' }));
  expect(
    await within(dialog).findByText('Этот логин уже занят'),
  ).toBeInTheDocument();
  expect(within(dialog).getByLabelText('ФИО')).toHaveValue('Иван Иванов');
  expect(within(dialog).getByLabelText('Логин')).toHaveValue('ivan');
  expect(within(dialog).getByLabelText('Подразделение')).toHaveValue(
    'Разработка',
  );
  expect(within(dialog).getByLabelText('Роль')).toHaveValue('Сотрудник');
  await user.click(within(dialog).getByRole('button', { name: 'Создать' }));
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Сотрудник создан',
  );
  expect(
    await screen.findByRole('cell', { name: 'Иван Иванов' }),
  ).toBeInTheDocument();
  const filter = screen.getByRole('textbox', { name: 'Логин' });
  await user.clear(filter);
  await user.type(filter, 'iva');
  await vi.waitFor(() => {
    expect(userQueries.at(-1)?.searchParams.get('username')).toBe('iva');
    expect(userQueries.at(-1)?.searchParams.has('usernameExact')).toBe(false);
  });
  window.removeEventListener(SERVER_UNAVAILABLE, unavailable);
  expect(bodies).toEqual([
    {
      fullName: 'Иван Иванов',
      username: 'ivan',
      departmentId: 7,
      role: 'EMPLOYEE',
    },
    {
      fullName: 'Иван Иванов',
      username: 'ivan',
      departmentId: 7,
      role: 'EMPLOYEE',
    },
    {
      fullName: 'Иван Иванов',
      username: 'ivan',
      departmentId: 7,
      role: 'EMPLOYEE',
    },
    {
      fullName: 'Иван Иванов',
      username: 'ivan',
      departmentId: 7,
      role: 'EMPLOYEE',
    },
    {
      fullName: 'Иван Иванов',
      username: 'ivan',
      departmentId: 7,
      role: 'EMPLOYEE',
    },
  ]);
});

it('аналитик не видит действие создания', () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify([]), {
          headers: { 'Content-Type': 'application/json' },
        }),
    ),
  );
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (g) => g().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider>
        <EmployeesPage accessToken="token" role="ANALYST" />
      </MantineProvider>
    </Provider>,
  );
  expect(
    screen.queryByRole('button', { name: 'Добавить сотрудника' }),
  ).not.toBeInTheDocument();
});

it.each(['departments', 'roles'])(
  'сохраняет форму и повторно загружает справочник %s после сетевой ошибки',
  async (failedPath) => {
    let rejectRequest!: (error: Error) => void;
    let attempts = 0;
    const unavailable = vi.fn();
    window.addEventListener(SERVER_UNAVAILABLE, unavailable);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (request: Request) => {
        const path = new URL(request.url).pathname;
        if (path.endsWith(`/${failedPath}`) && ++attempts === 1)
          return new Promise<Response>((_resolve, reject) => {
            rejectRequest = reject;
          });
        const body = path.endsWith('/departments')
          ? [{ id: 7, name: 'Разработка' }]
          : path.endsWith('/roles')
            ? [{ code: 'EMPLOYEE', title: 'Сотрудник' }]
            : { items: [], total: 0, page: 1, pageSize: 20 };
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
          <EmployeesPage accessToken="token" role="ADMIN" />
        </MantineProvider>
      </Provider>,
    );
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', { name: 'Добавить сотрудника' }),
    );
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('ФИО'), 'Иван Иванов');
    await user.type(within(dialog).getByLabelText('Логин'), 'ivan');
    await vi.waitFor(() => expect(rejectRequest).toBeDefined());
    rejectRequest(new TypeError('Network error'));
    const retry = await within(dialog).findByRole('button', {
      name:
        failedPath === 'departments'
          ? 'Повторить загрузку подразделений'
          : 'Повторить загрузку ролей',
    });
    expect(unavailable).not.toHaveBeenCalled();
    expect(within(dialog).getByLabelText('ФИО')).toHaveValue('Иван Иванов');
    expect(within(dialog).getByLabelText('Логин')).toHaveValue('ivan');
    await user.click(retry);
    await vi.waitFor(() =>
      expect(
        within(dialog).getByLabelText(
          failedPath === 'departments' ? 'Подразделение' : 'Роль',
        ),
      ).toBeEnabled(),
    );
    expect(within(dialog).getByLabelText('ФИО')).toHaveValue('Иван Иванов');
    window.removeEventListener(SERVER_UNAVAILABLE, unavailable);
  },
);
