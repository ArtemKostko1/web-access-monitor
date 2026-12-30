// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { configureStore } from '@reduxjs/toolkit';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, expect, it, vi } from 'vitest';
import { baseApi } from '../../src/api/base-api';
import { CategoriesPage } from '../../src/pages/CategoriesPage/CategoriesPage';
import { useDomainsQuery } from '../../src/api/domains-api';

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
it('показывает категории и создаёт новую', async () => {
  let items = [{ id: 1, name: 'Не определено', isSystem: true }];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      if (request.method === 'POST') {
        const body = (await request.json()) as { name: string };
        items = [...items, { id: 2, name: body.name, isSystem: false }];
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
        <CategoriesPage accessToken="token" role="ADMIN" />
      </MantineProvider>
    </Provider>,
  );
  expect(await screen.findByText('Не определено')).toBeInTheDocument();
  expect(screen.queryByText('Данные отсутствуют')).not.toBeInTheDocument();
  await userEvent.click(
    screen.getByRole('button', { name: 'Добавить категорию' }),
  );
  await userEvent.type(await screen.findByLabelText('Название'), 'Новости');
  await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  expect(await screen.findByText('Новости')).toBeInTheDocument();
});
it('сохраняет форму при конфликте и подтверждает закрытие', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) =>
      request.method === 'POST'
        ? new Response('{}', {
            status: 409,
            headers: { 'Content-Type': 'application/json' },
          })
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
        <CategoriesPage accessToken="token" role="ADMIN" />
      </MantineProvider>
    </Provider>,
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Добавить категорию' }),
  );
  await userEvent.type(await screen.findByLabelText('Название'), 'Новости');
  await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  expect(
    await screen.findByText('Категория с таким названием уже существует'),
  ).toBeInTheDocument();
  await userEvent.keyboard('{Escape}');
  expect(
    await screen.findByText('Выйти без сохранения изменений?'),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Остаться' }));
  expect(screen.getByLabelText('Название')).toHaveValue('Новости');
});
it('показывает системную категорию первой при сортировке в обоих направлениях', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json([
        { id: 2, name: 'Аналитика', isSystem: false },
        { id: 1, name: 'Не определено', isSystem: true },
        { id: 3, name: 'Новости', isSystem: false },
      ]),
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
        <CategoriesPage accessToken="token" role="ANALYST" />
      </MantineProvider>
    </Provider>,
  );
  await screen.findByText('Аналитика');
  const names = () =>
    within(screen.getByRole('table'))
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.textContent);
  expect(names()).toEqual(['Не определено', 'Аналитика', 'Новости']);
  expect(screen.queryByLabelText('Тип категории')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /Название/ }));
  expect(names()).toEqual(['Не определено', 'Новости', 'Аналитика']);
});
it('показывает пустой список без уведомления об ошибке', async () => {
  const { notifications } = await import('@mantine/notifications');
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
        <CategoriesPage accessToken="token" role="ANALYST" />
      </MantineProvider>
    </Provider>,
  );
  expect(await screen.findByText('Всего: 0')).toBeInTheDocument();
  expect(await screen.findByText('Данные отсутствуют')).toBeVisible();
  await vi.waitFor(() =>
    expect(
      Object.values(store.getState().api.queries).some(
        (entry) => entry?.status === 'fulfilled',
      ),
    ).toBe(true),
  );
  expect(show).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Поиск')).toBeInTheDocument();
  show.mockRestore();
});
it('учитывает поиск и не повторяет системную категорию на следующей странице', async () => {
  const items = [
    { id: 1, name: 'Не определено', isSystem: true },
    ...Array.from({ length: 21 }, (_, index) => ({
      id: index + 2,
      name: `Категория ${String(index).padStart(2, '0')}`,
      isSystem: false,
    })),
  ];
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(items)),
  );
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider>
        <CategoriesPage accessToken="token" role="ANALYST" />
      </MantineProvider>
    </Provider>,
  );
  expect(await screen.findByText('Не определено')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '2' }));
  expect(screen.queryByText('Не определено')).not.toBeInTheDocument();
  expect(screen.getByText('Категория 15')).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('Поиск'), 'несуществующая');
  expect(screen.getByText('Данные отсутствуют')).toBeVisible();
  await userEvent.clear(screen.getByLabelText('Поиск'));
  expect(screen.queryByText('Данные отсутствуют')).not.toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('Поиск'), 'категория 20');
  expect(screen.queryByText('Не определено')).not.toBeInTheDocument();
  expect(screen.getByText('Категория 20')).toBeInTheDocument();
  await userEvent.clear(screen.getByLabelText('Поиск'));
  await userEvent.type(screen.getByLabelText('Поиск'), 'не определено');
  expect(screen.getByText('Не определено')).toBeInTheDocument();
  expect(screen.queryByText('Категория 20')).not.toBeInTheDocument();
});
it('меняет число категорий в футере и возвращается на первую страницу', async () => {
  const items = [
    { id: 1, name: 'Не определено', isSystem: true },
    ...Array.from({ length: 55 }, (_, index) => ({
      id: index + 2,
      name: `Категория ${String(index).padStart(2, '0')}`,
      isSystem: false,
    })),
  ];
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(items)),
  );
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider>
        <CategoriesPage accessToken="token" role="ANALYST" />
      </MantineProvider>
    </Provider>,
  );
  expect(await screen.findByText('Не определено')).toBeInTheDocument();
  const selector = screen.getByLabelText('На странице');
  expect(selector.closest('footer')).not.toBeNull();
  expect(selector).toHaveValue('15');
  await userEvent.selectOptions(selector, '10');
  expect(screen.queryByText('Категория 09')).not.toBeInTheDocument();
  const scroll = screen.getByRole('table').parentElement!;
  scroll.scrollTop = 100;
  await userEvent.click(screen.getByRole('button', { name: '2' }));
  expect(scroll.scrollTop).toBe(0);
  expect(screen.queryByText('Не определено')).not.toBeInTheDocument();
  scroll.scrollTop = 100;
  await userEvent.selectOptions(selector, '25');
  expect(scroll.scrollTop).toBe(0);
  expect(screen.getByText('Не определено')).toBeInTheDocument();
  expect(screen.getByText('Категория 23')).toBeInTheDocument();
  expect(screen.queryByText('Категория 24')).not.toBeInTheDocument();
  await userEvent.selectOptions(selector, '50');
  expect(screen.getByText('Категория 48')).toBeInTheDocument();
  expect(screen.queryByText('Категория 49')).not.toBeInTheDocument();
});
it('не сообщает об отсутствии данных во время загрузки и при ошибке запроса', async () => {
  let finishRequest!: (response: Response) => void;
  vi.stubGlobal(
    'fetch',
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finishRequest = resolve;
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
        <Notifications />
        <CategoriesPage accessToken="token" role="ANALYST" />
      </MantineProvider>
    </Provider>,
  );
  expect(await screen.findByText('Загрузка…')).toBeInTheDocument();
  expect(screen.queryByText('Данные отсутствуют')).not.toBeInTheDocument();
  await vi.waitFor(() => expect(finishRequest).toBeDefined());
  finishRequest(Response.json({ message: 'Ошибка сервера' }, { status: 500 }));
  expect(
    await screen.findAllByText('Не удалось загрузить категории'),
  ).toHaveLength(1);
  expect(screen.queryByText('Данные отсутствуют')).not.toBeInTheDocument();
});

it('удаляет категорию с выбранной заменой и обновляет данные', async () => {
  let items = [
    { id: 1, name: 'Не определено', isSystem: true },
    { id: 2, name: 'Новости', isSystem: false },
    { id: 3, name: 'Работа', isSystem: false },
  ];
  let body: unknown;
  function DomainView() {
    const { data } = useDomainsQuery({
      token: 'token',
      search: '',
      sort: 'name',
      direction: 'asc',
      page: 1,
      limit: 10,
    });
    return <span>{data?.items[0]?.category.name}</span>;
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      if (request.method === 'DELETE') {
        body = await request.json();
        items = items.filter((item) => item.id !== 2);
        return new Response(null, { status: 204 });
      }
      if (request.url.includes('/domains'))
        return Response.json({
          items: [
            {
              id: 5,
              name: 'example.com',
              category: body
                ? { id: 3, name: 'Работа', isSystem: false }
                : { id: 2, name: 'Новости', isSystem: false },
            },
          ],
          total: 1,
        });
      return Response.json(items);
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
        <CategoriesPage accessToken="token" role="ADMIN" />
        <DomainView />
      </MantineProvider>
    </Provider>,
  );
  await screen.findAllByText('Новости');
  const row = screen
    .getAllByText('Новости')
    .find((element) => element.closest('tr'))!
    .closest('tr')!;
  await userEvent.click(within(row).getByRole('button', { name: 'Удалить' }));
  await screen.findByRole('dialog', { name: 'Удалить категорию?' });
  await userEvent.selectOptions(screen.getByLabelText('Категория замены'), '3');
  await userEvent.click(
    screen.getByRole('button', { name: 'Подтвердить удаление' }),
  );
  await vi.waitFor(() =>
    expect(screen.queryByText('Новости')).not.toBeInTheDocument(),
  );
  expect(body).toEqual({ replacementCategoryId: 3 });
  await vi.waitFor(() => expect(screen.getAllByText('Работа')).toHaveLength(2));
});

it('отменяет сортировку категорий в цикле сортировки', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json([
        { id: 2, name: 'Яблоко', isSystem: false },
        { id: 3, name: 'Архив', isSystem: false },
      ]),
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
        <CategoriesPage accessToken="token" role="ANALYST" />
      </MantineProvider>
    </Provider>,
  );
  await screen.findByText('Яблоко');
  const header = screen.getByRole('columnheader', { name: /Название/ });
  const button = screen.getByRole('button', { name: /Название/ });
  expect(header).toHaveAttribute('aria-sort', 'ascending');
  await userEvent.click(button);
  expect(header).toHaveAttribute('aria-sort', 'descending');
  await userEvent.click(button);
  expect(header).not.toHaveAttribute('aria-sort', 'ascending');
  expect(header).not.toHaveAttribute('aria-sort', 'descending');
});

it('сохраняет выбранную замену при сетевой ошибке удаления', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      if (request.method === 'DELETE') throw new TypeError('Network error');
      return Response.json([
        { id: 1, name: 'Не определено', isSystem: true },
        { id: 2, name: 'Новости', isSystem: false },
        { id: 3, name: 'Работа', isSystem: false },
      ]);
    }),
  );
  const unavailable = vi.fn();
  window.addEventListener('app:server-unavailable', unavailable);
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
  try {
    render(
      <Provider store={store}>
        <MantineProvider>
          <CategoriesPage accessToken="token" role="ADMIN" />
        </MantineProvider>
      </Provider>,
    );
    const row = (await screen.findByText('Новости')).closest('tr')!;
    await userEvent.click(within(row).getByRole('button', { name: 'Удалить' }));
    await userEvent.selectOptions(
      await screen.findByLabelText('Категория замены'),
      '3',
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Подтвердить удаление' }),
    );
    await vi.waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Подтвердить удаление' }),
      ).toBeEnabled(),
    );
    expect(screen.getByLabelText('Категория замены')).toHaveValue('3');
    expect(unavailable).not.toHaveBeenCalled();
  } finally {
    window.removeEventListener('app:server-unavailable', unavailable);
  }
});
