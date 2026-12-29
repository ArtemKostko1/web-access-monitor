// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { MantineProvider } from '@mantine/core';
import { Notifications, notifications } from '@mantine/notifications';
import { configureStore } from '@reduxjs/toolkit';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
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
  await userEvent.type(await screen.findByLabelText('Название'), 'Маркетинг');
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
  await userEvent.type(await screen.findByLabelText('Название'), 'Отдел');
  await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  expect(
    await screen.findByText('Подразделение с таким названием уже существует'),
  ).toBeInTheDocument();
  expect(screen.getByLabelText('Название')).toHaveValue('Отдел');
  await userEvent.keyboard('{Escape}');
  expect(
    await screen.findByText('Выйти без сохранения изменений?'),
  ).toBeInTheDocument();
  await userEvent.click(
    await screen.findByRole('button', { name: 'Остаться' }),
  );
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
  await userEvent.clear(await screen.findByLabelText('Название'));
  await userEvent.type(screen.getByLabelText('Название'), 'Разработка ПО');
  await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  expect(await screen.findByText('Разработка ПО')).toBeInTheDocument();
});

it.each(['Отмена', 'крестик', 'фон', 'Escape'])(
  'показывает подтверждение поверх изменённой формы при закрытии: %s',
  async (method) => {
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
          <DepartmentsPage accessToken="token" role="ADMIN" />
        </MantineProvider>
      </Provider>,
    );
    await screen.findByText('Отдел');
    await userEvent.click(screen.getByRole('button', { name: 'Изменить' }));
    const input = await screen.findByLabelText('Название');
    await userEvent.type(input, ' новый');
    const form = screen.getByRole('dialog', { name: 'Изменить подразделение' });
    if (method === 'Отмена')
      await userEvent.click(
        within(form).getByRole('button', { name: 'Отмена' }),
      );
    if (method === 'крестик')
      await userEvent.click(
        within(form).getByRole('button', { name: 'Закрыть' }),
      );
    if (method === 'фон') {
      const overlay = form
        .closest('.mantine-Modal-root')
        ?.querySelector('.mantine-Modal-overlay');
      if (!overlay) throw new Error('Overlay not found');
      fireEvent.click(overlay);
    }
    if (method === 'Escape') await userEvent.keyboard('{Escape}');
    const confirmation = await screen.findByRole('dialog', {
      name: 'Несохранённые изменения',
    });
    await vi.waitFor(() => expect(confirmation).toBeVisible());
    expect(form).toHaveAttribute('data-hidden', 'true');
    await userEvent.click(
      within(confirmation).getByRole('button', { name: 'Остаться' }),
    );
    expect(await screen.findByLabelText('Название')).toHaveValue('Отдел новый');
    await userEvent.click(screen.getByRole('button', { name: 'Отмена' }));
    await userEvent.click(
      within(
        await screen.findByRole('dialog', { name: 'Несохранённые изменения' }),
      ).getByRole('button', { name: 'Выйти' }),
    );
    await vi.waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Изменить подразделение' }),
      ).not.toBeInTheDocument(),
    );
  },
);

it('показывает уведомление при ошибке загрузки подразделений', async () => {
  notifications.clean();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 503 })),
  );
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider>
        <Notifications />
        <DepartmentsPage accessToken="token" role="ADMIN" />
      </MantineProvider>
    </Provider>,
  );
  expect(
    await screen.findAllByText('Не удалось загрузить подразделения'),
  ).not.toHaveLength(0);
  await vi.waitFor(() =>
    expect(
      screen.getAllByText('Не удалось загрузить подразделения'),
    ).toHaveLength(2),
  );
});

it('распределяет сотрудников и удаляет подразделение после подтверждения', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  let items = [
    { id: 1, name: 'Исходный' },
    { id: 2, name: 'Целевой' },
  ];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      if (request.method === 'DELETE') {
        expect(await request.json()).toEqual({
          transfers: [{ employeeId: 7, departmentId: 2 }],
        });
        items = items.slice(1);
        return new Response(null, { status: 204 });
      }
      if (request.url.includes('/departments/1/employees'))
        return new Response(
          JSON.stringify([
            { id: 7, fullName: 'Иван', username: 'ivan', blocked: true },
          ]),
          { headers: { 'Content-Type': 'application/json' } },
        );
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
  await screen.findByText('Исходный');
  await userEvent.click(screen.getAllByRole('button', { name: 'Удалить' })[0]);
  expect(
    await screen.findByRole('checkbox', { name: /Иван/ }),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole('checkbox', { name: /Иван/ }));
  await userEvent.selectOptions(
    screen.getByRole('combobox', { name: 'Целевое подразделение' }),
    '2',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Перевести' }));
  expect(
    screen.getByRole('button', { name: 'Удалить подразделение' }),
  ).toBeEnabled();
  await userEvent.click(
    screen.getByRole('button', { name: 'Удалить подразделение' }),
  );
  await vi.waitFor(() =>
    expect(screen.queryByText('Исходный')).not.toBeInTheDocument(),
  );
});

it('сохраняет распределение при конфликте состава и позволяет повторить сохранение', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const departments = [
    { id: 1, name: 'Исходный' },
    { id: 2, name: 'Целевой' },
  ];
  let employees = [
    { id: 7, fullName: 'Иван', username: 'ivan', blocked: false },
  ];
  let attempts = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      if (request.method === 'DELETE') {
        attempts++;
        if (attempts === 1) {
          employees = [
            ...employees,
            { id: 8, fullName: 'Анна', username: 'anna', blocked: true },
          ];
          return new Response(JSON.stringify({ message: 'Состав изменился' }), {
            status: 409,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        expect(await request.json()).toEqual({
          transfers: [
            { employeeId: 7, departmentId: 2 },
            { employeeId: 8, departmentId: 2 },
          ],
        });
        return new Response(null, { status: 204 });
      }
      return new Response(
        JSON.stringify(
          request.url.includes('/employees') ? employees : departments,
        ),
        { headers: { 'Content-Type': 'application/json' } },
      );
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
  await screen.findByText('Исходный');
  await userEvent.click(screen.getAllByRole('button', { name: 'Удалить' })[0]);
  await userEvent.click(await screen.findByRole('checkbox', { name: /Иван/ }));
  await userEvent.selectOptions(
    screen.getByRole('combobox', { name: 'Целевое подразделение' }),
    '2',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Перевести' }));
  await userEvent.click(screen.getByRole('button', { name: 'Отмена' }));
  await userEvent.click(
    await screen.findByRole('button', { name: 'Остаться' }),
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Удалить подразделение' }),
  );
  await userEvent.click(await screen.findByRole('checkbox', { name: /Анна/ }));
  expect(screen.getByText(/Иван.*Целевой/)).toBeInTheDocument();
  await userEvent.selectOptions(
    screen.getByRole('combobox', { name: 'Целевое подразделение' }),
    '2',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Перевести' }));
  await userEvent.click(
    screen.getByRole('button', { name: 'Удалить подразделение' }),
  );
  await vi.waitFor(() => expect(attempts).toBe(2));
});
