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
              : {
                  items: [
                    {
                      id: 1,
                      fullName: 'Иван Иванов',
                      username: 'ivan',
                      department: 'Отдел',
                      departmentId: 1,
                      role: 'ANALYST',
                      blocked: false,
                      createdAt: '2026-01-01T00:00:00Z',
                    },
                  ],
                  total: 1,
                  page: 1,
                  pageSize: 20,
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
});

it('передаёт пагинацию, сортировку и фильтры и сбрасывает страницу', async () => {
  const requests: URL[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith('/departments'))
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
  const previous = screen.getByRole('button', { name: 'Назад' });
  const next = await screen.findByRole('button', { name: 'Вперёд' });
  expect(previous.querySelector('svg')).toBeInTheDocument();
  expect(next.querySelector('svg')).toBeInTheDocument();
  expect(previous).toHaveTextContent('');
  expect(next).toHaveTextContent('');
  await user.click(next);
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
      const body = url.pathname.endsWith('/departments')
        ? [
            { id: 7, name: 'Разработка' },
            { id: 9, name: 'Поддержка' },
          ]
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
