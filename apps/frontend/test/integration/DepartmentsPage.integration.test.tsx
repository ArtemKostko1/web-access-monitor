// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { MantineProvider } from '@mantine/core';
import { configureStore } from '@reduxjs/toolkit';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, expect, it, vi } from 'vitest';
import { baseApi } from '../../src/api/base-api';
import { DepartmentsPage } from '../../src/pages/DepartmentsPage/DepartmentsPage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

it('показывает список и создаёт подразделение', async () => {
  let items = [{ id: 1, name: 'Разработка' }];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      if (request.method === 'POST') {
        const body = (await request.json()) as { name: string };
        items = [...items, { id: 2, name: body.name }];
        return new Response(JSON.stringify(items[1]), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(items), {
        headers: { 'Content-Type': 'application/json' },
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
        <DepartmentsPage accessToken="token" role="ADMIN" />
      </MantineProvider>
    </Provider>,
  );
  expect(await screen.findByText('Разработка')).toBeInTheDocument();
  await userEvent.click(
    screen.getByRole('button', { name: 'Добавить подразделение' }),
  );
  await userEvent.type(screen.getByLabelText('Название'), 'Маркетинг');
  await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  expect(await screen.findByText('Маркетинг')).toBeInTheDocument();
});

it('сохраняет введённое название при конфликте и подтверждает закрытие изменённой формы', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) =>
      request.method === 'POST'
        ? new Response(
            JSON.stringify({
              message: 'Подразделение с таким названием уже существует',
            }),
            { status: 409, headers: { 'Content-Type': 'application/json' } },
          )
        : new Response('[]', {
            headers: { 'Content-Type': 'application/json' },
          }),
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
        <DepartmentsPage accessToken="token" role="ADMIN" />
      </MantineProvider>
    </Provider>,
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Добавить подразделение' }),
  );
  await userEvent.type(screen.getByLabelText('Название'), 'Отдел');
  await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  expect(
    await screen.findByText('Подразделение с таким названием уже существует'),
  ).toBeInTheDocument();
  expect(screen.getByLabelText('Название')).toHaveValue('Отдел');
  await userEvent.keyboard('{Escape}');
  expect(
    await screen.findByText('Выйти без сохранения изменений?'),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Остаться' }));
  expect(screen.getByLabelText('Название')).toHaveValue('Отдел');
});

it('показывает аналитику список без действий изменения', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify([{ id: 1, name: 'Отдел' }]), {
          headers: { 'Content-Type': 'application/json' },
        }),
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
        <DepartmentsPage accessToken="token" role="ANALYST" />
      </MantineProvider>
    </Provider>,
  );
  expect(await screen.findByText('Отдел')).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Добавить подразделение' }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Изменить' }),
  ).not.toBeInTheDocument();
});

it('ищет и переименовывает подразделение', async () => {
  let items = [
    { id: 1, name: 'Разработка' },
    { id: 2, name: 'Продажи' },
  ];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      if (request.method === 'PATCH') {
        const body = (await request.json()) as { name: string };
        items = [{ id: 1, name: body.name }, items[1]];
        return new Response(JSON.stringify(items[0]), {
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(items), {
        headers: { 'Content-Type': 'application/json' },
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
        <DepartmentsPage accessToken="token" role="ADMIN" />
      </MantineProvider>
    </Provider>,
  );
  expect(await screen.findByText('Разработка')).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('Поиск'), 'разраб');
  expect(screen.queryByText('Продажи')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Изменить' }));
  await userEvent.clear(screen.getByLabelText('Название'));
  await userEvent.type(screen.getByLabelText('Название'), 'Разработка ПО');
  await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  expect(await screen.findByText('Разработка ПО')).toBeInTheDocument();
});
