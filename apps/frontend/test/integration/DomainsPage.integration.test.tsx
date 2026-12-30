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
import { DomainsPage } from '../../src/pages/DomainsPage/DomainsPage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it('создаёт домен и обновляет список', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  let items: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      if (request.url.includes('/categories'))
        return Response.json([
          { id: 1, name: 'Не определено', isSystem: true },
        ]);
      if (request.method === 'POST') {
        const body = (await request.json()) as { name: string };
        items = [
          {
            id: 1,
            name: body.name,
            category: { id: 1, name: 'Не определено', isSystem: true },
          },
        ];
        return Response.json(items[0], { status: 201 });
      }
      return Response.json({ items, total: items.length });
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
        <DomainsPage accessToken="token" role="ADMIN" />
      </MantineProvider>
    </Provider>,
  );
  expect(await screen.findByText('Данные отсутствуют')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Добавить домен' }));
  await userEvent.type(
    await screen.findByRole('textbox', { name: /Домен/ }),
    'example.com',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  expect(await screen.findByText('example.com')).toBeInTheDocument();
  expect(screen.queryByText('Данные отсутствуют')).not.toBeInTheDocument();
});
it('аналитик видит список и фильтрует домены, но не может изменять их', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const fetcher = vi.fn(async (request: Request) =>
    request.url.includes('/categories')
      ? Response.json([
          { id: 1, name: 'Не определено', isSystem: true },
          { id: 2, name: 'Новости', isSystem: false },
        ])
      : Response.json({
          items: [
            {
              id: 3,
              name: 'example.com',
              category: { id: 1, name: 'Не определено', isSystem: true },
            },
          ],
          total: 1,
        }),
  );
  vi.stubGlobal('fetch', fetcher);
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider>
        <DomainsPage accessToken="token" role="ANALYST" />
      </MantineProvider>
    </Provider>,
  );
  expect(await screen.findByText('example.com')).toBeInTheDocument();
  expect(screen.getByLabelText('Не определено')).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Добавить домен' }),
  ).not.toBeInTheDocument();
  await userEvent.selectOptions(screen.getByLabelText('Категория'), '2');
  expect(
    fetcher.mock.calls.some(([request]) =>
      request.url.includes('categoryId=2'),
    ),
  ).toBe(true);
});
it('показывает категорию дубликата и сохраняет изменённую форму', async () => {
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
    vi.fn(async (request: Request) =>
      request.method === 'POST'
        ? Response.json(
            { message: 'Домен уже существует. Категория: Новости' },
            { status: 409 },
          )
        : request.url.includes('/categories')
          ? Response.json([{ id: 1, name: 'Не определено', isSystem: true }])
          : Response.json({ items: [], total: 0 }),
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
        <DomainsPage accessToken="token" role="ADMIN" />
      </MantineProvider>
    </Provider>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Добавить домен' }));
  const field = await screen.findByRole('textbox', { name: /Домен/ });
  await userEvent.type(field, 'example.com');
  await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  expect(
    await screen.findByText('Домен уже существует. Категория: Новости'),
  ).toBeInTheDocument();
  await userEvent.keyboard('{Escape}');
  expect(
    await screen.findByText('Выйти без сохранения изменений?'),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Остаться' }));
  expect(field).toHaveValue('example.com');
});
it('выбирает число доменов в футере и возвращается на первую страницу', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const requests: URL[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith('/categories')) return Response.json([]);
      requests.push(url);
      return Response.json({
        items: Array.from(
          { length: Number(url.searchParams.get('limit')) },
          (_, index) => ({
            id: index + 1,
            name: `domain${index}.example`,
            category: { id: 2, name: 'Новости', isSystem: false },
          }),
        ),
        total: 100,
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
        <DomainsPage accessToken="token" role="ANALYST" />
      </MantineProvider>
    </Provider>,
  );
  const selector = await screen.findByLabelText('На странице');
  expect(selector).toHaveValue('15');
  expect(
    within(selector)
      .getAllByRole('option')
      .map((option) => (option as HTMLOptionElement).value),
  ).toEqual(['10', '15', '25', '50']);
  expect(await screen.findByText('domain14.example')).toBeInTheDocument();
  expect(screen.queryByText('domain15.example')).not.toBeInTheDocument();
  await vi.waitFor(() => {
    expect(requests[0]?.searchParams.get('limit')).toBe('15');
    expect(requests[0]?.searchParams.get('sort')).toBe('name');
    expect(requests[0]?.searchParams.get('direction')).toBe('asc');
  });
  await userEvent.click(await screen.findByRole('button', { name: '2' }));
  await vi.waitFor(() =>
    expect(requests.at(-1)?.searchParams.get('page')).toBe('2'),
  );
  expect(selector.closest('footer')).not.toBeNull();
  const scroll = screen.getByRole('table').parentElement!;
  scroll.scrollTop = 100;
  await userEvent.selectOptions(selector, '25');
  expect(scroll.scrollTop).toBe(0);
  await vi.waitFor(() => {
    expect(requests.at(-1)?.searchParams.get('limit')).toBe('25');
    expect(requests.at(-1)?.searchParams.get('page')).toBe('1');
  });
  expect(await screen.findByText('domain24.example')).toBeInTheDocument();
  await userEvent.selectOptions(selector, '50');
  expect(selector).toHaveValue('50');
  expect(await screen.findByText('domain49.example')).toBeInTheDocument();
  await userEvent.selectOptions(selector, '10');
  expect(selector).toHaveValue('10');
  await vi.waitFor(() =>
    expect(screen.queryByText('domain10.example')).not.toBeInTheDocument(),
  );
});

it('показывает пустую таблицу без уведомления, если домены не получены', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) =>
      request.url.includes('/categories')
        ? Response.json([])
        : Response.json({ message: 'Ошибка сервера' }, { status: 500 }),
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
        <DomainsPage accessToken="token" role="ADMIN" />
      </MantineProvider>
    </Provider>,
  );
  const message = await screen.findByText('Данные отсутствуют');
  expect(message).toBeVisible();
  expect(
    message.closest('[role="status"]')?.querySelector('svg'),
  ).toBeVisible();
  expect(
    screen.queryByText('Не удалось загрузить домены'),
  ).not.toBeInTheDocument();
});

it('после удаления последнего домена переходит на предыдущую страницу', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const category = { id: 1, name: 'Не определено', isSystem: true };
  let items = Array.from({ length: 16 }, (_, index) => ({
    id: index + 1,
    name: `domain${index + 1}.com`,
    category,
  }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      if (request.url.includes('/categories')) return Response.json([category]);
      if (request.method === 'DELETE') {
        items = items.filter((item) => item.id !== 16);
        return new Response(null, { status: 204 });
      }
      const url = new URL(request.url);
      const page = Number(url.searchParams.get('page'));
      const limit = Number(url.searchParams.get('limit'));
      return Response.json({
        items: items.slice((page - 1) * limit, page * limit),
        total: items.length,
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
        <DomainsPage accessToken="token" role="ADMIN" />
      </MantineProvider>
    </Provider>,
  );
  expect(await screen.findByText('domain1.com')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: '2' }));
  expect(await screen.findByText('domain16.com')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Удалить' }));
  const dialog = await screen.findByRole('dialog', { name: 'Удалить домен?' });
  await userEvent.click(
    within(dialog).getByRole('button', { name: 'Удалить' }),
  );
  expect(await screen.findByText('domain1.com')).toBeVisible();
});

it('переключает сортировку доменов между категорией и именем без sort=id', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const urls: URL[] = [];
  const fetcher = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    if (url.pathname.includes('/categories')) return Response.json([]);
    urls.push(url);
    return Response.json({ items: [], total: 0 });
  });
  vi.stubGlobal('fetch', fetcher);
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider>
        <DomainsPage accessToken="token" role="ADMIN" />
      </MantineProvider>
    </Provider>,
  );
  await screen.findByText('Данные отсутствуют');
  const categoryHeader = screen.getByRole('columnheader', { name: /Категория/ });
  const nameHeader = screen.getByRole('columnheader', { name: /Домен/ });
  const button = screen.getByRole('button', { name: /Категория/ });
  expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');
  await userEvent.click(button);
  expect(categoryHeader).toHaveAttribute('aria-sort', 'ascending');
  await vi.waitFor(() =>
    expect(urls.at(-1)?.searchParams.get('sort')).toBe('category'),
  );
  await userEvent.click(button);
  expect(categoryHeader).toHaveAttribute('aria-sort', 'descending');
  await vi.waitFor(() =>
    expect(urls.at(-1)?.searchParams.get('direction')).toBe('desc'),
  );
  await userEvent.click(button);
  expect(categoryHeader).not.toHaveAttribute('aria-sort');
  expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');
  await userEvent.click(
    screen.getByRole('button', { name: /Домен/ }),
  );
  await vi.waitFor(() => {
    expect(urls.at(-1)?.searchParams.get('sort')).toBe('name');
    expect(urls.at(-1)?.searchParams.get('direction')).toBe('desc');
  });
  expect(urls.every((url) => url.searchParams.get('sort') !== 'id')).toBe(true);
});
