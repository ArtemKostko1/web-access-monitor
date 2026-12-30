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
  let employees = [
    {
      id: 7,
      fullName: 'Иван Иванов',
      username: 'ivan',
      roleTitle: 'Сотрудник',
      blocked: true,
    },
  ];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      if (request.method === 'POST' && request.url.includes('/transfers')) {
        expect(await request.json()).toEqual({
          employeeIds: [7],
          departmentId: 2,
        });
        employees = [];
        return new Response(null, { status: 204 });
      }
      if (request.method === 'DELETE') {
        expect(await request.json()).toEqual({
          transfers: [],
        });
        items = items.slice(1);
        return new Response(null, { status: 204 });
      }
      if (request.url.includes('/departments/1/employees'))
        return new Response(JSON.stringify(employees), {
          headers: { 'Content-Type': 'application/json' },
        });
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
    await screen.findByRole('checkbox', {
      name: /Иван Иванов.*ivan.*Сотрудник/,
    }),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole('checkbox', { name: /Иван/ }));
  await userEvent.selectOptions(
    screen.getByRole('combobox', { name: 'Целевое подразделение' }),
    '2',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Перевести' }));
  await vi.waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Удалить подразделение' }),
    ).toBeEnabled(),
  );
  expect(
    screen.queryByText('Запланированные переводы'),
  ).not.toBeInTheDocument();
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
    {
      id: 7,
      fullName: 'Иван',
      username: 'ivan',
      roleTitle: 'Аналитик',
      blocked: false,
    },
  ];
  let attempts = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      if (request.method === 'POST' && request.url.includes('/transfers')) {
        const body = (await request.json()) as { employeeIds: number[] };
        employees = employees.filter(
          (item) => !body.employeeIds.includes(item.id),
        );
        return new Response(null, { status: 204 });
      }
      if (request.method === 'DELETE') {
        attempts++;
        if (attempts === 1) {
          employees = [
            {
              id: 8,
              fullName: 'Анна',
              username: 'anna',
              roleTitle: 'Сотрудник',
              blocked: true,
            },
          ];
          return new Response(JSON.stringify({ message: 'Состав изменился' }), {
            status: 409,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        expect(await request.json()).toEqual({
          transfers: [],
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
  await vi.waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Удалить подразделение' }),
    ).toBeEnabled(),
  );
  await userEvent.click(screen.getByRole('button', { name: 'Отмена' }));
  await userEvent.click(screen.getAllByRole('button', { name: 'Удалить' })[0]);
  await vi.waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Удалить подразделение' }),
    ).toBeEnabled(),
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Удалить подразделение' }),
  );
  await userEvent.click(await screen.findByRole('checkbox', { name: /Анна/ }));
  expect(
    screen.queryByText('Запланированные переводы'),
  ).not.toBeInTheDocument();
  await userEvent.selectOptions(
    screen.getByRole('combobox', { name: 'Целевое подразделение' }),
    '2',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Перевести' }));
  await vi.waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Удалить подразделение' }),
    ).toBeEnabled(),
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Удалить подразделение' }),
  );
  await vi.waitFor(() => expect(attempts).toBe(2));
});

it('сохраняет окно после потери ответа и обновляет состав перед повторной операцией', async () => {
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
    {
      id: 7,
      fullName: 'Иван',
      username: 'ivan',
      roleTitle: 'Сотрудник',
      blocked: false,
    },
  ];
  const unavailable = vi.fn();
  window.addEventListener('app:server-unavailable', unavailable);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      if (request.method === 'POST' && request.url.includes('/transfers')) {
        employees = [];
        throw new TypeError('Network unavailable after transfer');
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
  expect(
    await screen.findByRole('button', { name: 'Обновить список' }),
  ).toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: /Иван/ })).toBeChecked();
  expect(screen.getByRole('button', { name: 'Перевести' })).toBeDisabled();
  expect(unavailable).not.toHaveBeenCalled();
  await userEvent.click(
    screen.getByRole('button', { name: 'Обновить список' }),
  );
  await vi.waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Удалить подразделение' }),
    ).toBeEnabled(),
  );
  expect(
    screen.queryByRole('checkbox', { name: /Иван/ }),
  ).not.toBeInTheDocument();
  window.removeEventListener('app:server-unavailable', unavailable);
});
it('пустой список подразделений не сообщает об ошибке загрузки', async () => {
  const show = vi.spyOn(notifications, 'show');
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response('[]', { headers: { 'Content-Type': 'application/json' } }),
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
  await vi.waitFor(() =>
    expect(
      Object.values(store.getState().api.queries).some(
        (entry) => entry?.status === 'fulfilled',
      ),
    ).toBe(true),
  );
  expect(screen.getByText('Всего: 0')).toBeInTheDocument();
  expect(await screen.findByText('Данные отсутствуют')).toBeVisible();
  expect(show).not.toHaveBeenCalled();
  show.mockRestore();
});
it('позволяет выбрать число подразделений в футере', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json(
        Array.from({ length: 30 }, (_, index) => ({
          id: index + 1,
          name: `Отдел ${String(index).padStart(2, '0')}`,
        })),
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
        <DepartmentsPage accessToken="token" role="ANALYST" />
      </MantineProvider>
    </Provider>,
  );
  expect(await screen.findByText('Отдел 00')).toBeInTheDocument();
  const selector = screen.getByLabelText('На странице');
  expect(selector.closest('footer')).not.toBeNull();
  expect(selector).toHaveValue('15');
  await userEvent.selectOptions(selector, '10');
  await userEvent.click(screen.getByRole('button', { name: '2' }));
  expect(screen.getByText('Отдел 10')).toBeInTheDocument();
  const scroll = screen.getByRole('table').parentElement!;
  scroll.scrollTop = 100;
  await userEvent.selectOptions(selector, '25');
  expect(scroll.scrollTop).toBe(0);
  expect(screen.getByText('Отдел 00')).toBeInTheDocument();
  expect(screen.getByText('Отдел 24')).toBeInTheDocument();
  expect(screen.queryByText('Отдел 25')).not.toBeInTheDocument();
});
