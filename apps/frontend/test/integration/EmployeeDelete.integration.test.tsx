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
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { baseApi } from '../../src/api/base-api';
import { EmployeesPage } from '../../src/pages/EmployeesPage/EmployeesPage';

const departments = [{ id: 7, name: 'Разработка' }];
const roles = [
  { code: 'ADMIN', title: 'Администратор' },
  { code: 'ANALYST', title: 'Аналитик' },
  { code: 'EMPLOYEE', title: 'Сотрудник' },
];
const selfEmployee = {
  id: 11,
  fullName: 'Админов Админ',
  username: 'adminov',
  departmentId: 7,
  department: 'Разработка',
  role: 'ADMIN',
  roleTitle: 'Администратор',
  blocked: false,
  createdAt: '2026-01-01T00:00:00Z',
};
const activeEmployee = {
  id: 22,
  fullName: 'Петров Пётр',
  username: 'petrov',
  departmentId: 7,
  department: 'Разработка',
  role: 'ANALYST',
  roleTitle: 'Аналитик',
  blocked: false,
  createdAt: '2026-01-01T00:00:00Z',
};

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  notifications.clean();
  vi.unstubAllGlobals();
});

function renderPage(role = 'ADMIN') {
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (g) => g().concat(baseApi.middleware),
  });
  return render(
    <Provider store={store}>
      <MantineProvider>
        <Notifications />
        <EmployeesPage accessToken="token" role={role} />
      </MantineProvider>
    </Provider>,
  );
}

type UsersPageResponse = {
  items: unknown[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
};

function mockFetch(
  options: {
    onUsersGet?: (page: number, params: URLSearchParams) => UsersPageResponse;
    onDelete?: (id: number) => Promise<Response> | Response;
  } = {},
) {
  const deleteUrls: string[] = [];
  const usersGets: URL[] = [];
  const fetchMock = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path.endsWith('/auth/me'))
      return Response.json({ id: 11, role: 'ADMIN' });
    if (path.endsWith('/departments')) return Response.json(departments);
    if (path.endsWith('/roles')) return Response.json(roles);
    if (path.endsWith('/users') && request.method === 'GET') {
      const page = Number(url.searchParams.get('page') ?? 1);
      usersGets.push(url);
      return Response.json(
        options.onUsersGet
          ? options.onUsersGet(page, url.searchParams)
          : {
              items: [selfEmployee, activeEmployee],
              total: 2,
              page,
              pageSize: 15,
              pages: 1,
            },
      );
    }
    if (/\/users\/\d+$/.test(path) && request.method === 'DELETE') {
      deleteUrls.push(path);
      return options.onDelete
        ? options.onDelete(Number(path.split('/').at(-1)))
        : new Response(null, { status: 204 });
    }
    return Response.json({});
  });
  vi.stubGlobal('fetch', fetchMock);
  return { deleteUrls, usersGets, fetchMock };
}

function rowFor(name: string): HTMLElement {
  return screen.getByRole('cell', { name }).closest('tr')!;
}

async function openDeleteModal(
  user: ReturnType<typeof userEvent.setup>,
  fullName = 'Петров Пётр',
) {
  await user.click(
    within(rowFor(fullName)).getByRole('button', { name: 'Удалить' }),
  );
  return screen.findByRole('dialog');
}

it('показывает кнопку «Удалить» на чужих строках для ADMIN и скрывает её на своей строке и у ANALYST', async () => {
  mockFetch();
  renderPage('ADMIN');
  await screen.findByText('Петров Пётр');

  const ownLabels = within(rowFor('Админов Админ'))
    .getAllByRole('button')
    .map((b) => b.getAttribute('aria-label'));
  expect(ownLabels).toEqual(['Изменить']);

  const otherLabels = within(rowFor('Петров Пётр'))
    .getAllByRole('button')
    .map((b) => b.getAttribute('aria-label'));
  expect(otherLabels).toEqual(['Изменить', 'Заблокировать', 'Удалить']);

  cleanup();
  mockFetch();
  renderPage('ANALYST');
  await screen.findByText('Петров Пётр');
  expect(screen.queryByRole('button', { name: 'Удалить' })).toBeNull();
  expect(screen.queryByRole('columnheader', { name: 'Действия' })).toBeNull();
});

it('открывает подтверждение с ФИО, логином и пояснением и отменяет без запроса и без предупреждения об изменениях', async () => {
  const user = userEvent.setup();
  const { deleteUrls } = mockFetch();
  renderPage('ADMIN');
  await screen.findByText('Петров Пётр');

  const dialog = await openDeleteModal(user);
  expect(
    within(dialog).getByRole('heading', { name: /Удал/ }),
  ).toBeInTheDocument();
  expect(dialog).toHaveTextContent('Петров Пётр');
  expect(dialog).toHaveTextContent('petrov');
  expect(dialog).toHaveTextContent(/доступ/i);
  expect(dialog).toHaveTextContent(/историческ/i);
  expect(
    within(dialog).getByRole('button', { name: 'Отмена' }),
  ).toBeEnabled();
  expect(
    within(dialog).getByRole('button', { name: 'Удалить' }),
  ).toBeEnabled();

  await user.click(within(dialog).getByRole('button', { name: 'Отмена' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(deleteUrls).toEqual([]);
  expect(
    screen.queryByText('Выйти без сохранения изменений?'),
  ).not.toBeInTheDocument();
});

it('подтверждает удаление: DELETE, закрытие, уведомление «Сотрудник удалён» и обновлённый список', async () => {
  const user = userEvent.setup();
  let removed = false;
  const { deleteUrls } = mockFetch({
    onUsersGet: () => {
      const items = removed ? [selfEmployee] : [selfEmployee, activeEmployee];
      return {
        items,
        total: items.length,
        page: 1,
        pageSize: 15,
        pages: 1,
      };
    },
    onDelete: (id) => {
      removed = true;
      return new Response(null, { status: 204, headers: { 'X-Id': String(id) } });
    },
  });
  renderPage('ADMIN');
  await screen.findByText('Петров Пётр');

  const dialog = await openDeleteModal(user);
  await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(deleteUrls).toEqual(['/api/users/22']);
  expect(await screen.findByText('Сотрудник удалён')).toBeInTheDocument();
  await waitFor(() =>
    expect(screen.queryByText('Петров Пётр')).not.toBeInTheDocument(),
  );
});

it('блокирует закрытие и повторную отправку во время запроса удаления', async () => {
  const user = userEvent.setup();
  let resolveDelete: ((value: Response) => void) | undefined;
  const pendingResponse = new Promise<Response>((resolve) => {
    resolveDelete = resolve;
  });
  const { deleteUrls } = mockFetch({
    onDelete: () => pendingResponse,
  });
  renderPage('ADMIN');
  await screen.findByText('Петров Пётр');

  const dialog = await openDeleteModal(user);
  const confirmButton = within(dialog).getByRole('button', { name: 'Удалить' });
  await user.click(confirmButton);

  await waitFor(() =>
    expect(
      within(dialog).getByRole('button', { name: 'Отмена' }),
    ).toBeDisabled(),
  );
  expect(confirmButton).toBeDisabled();
  expect(within(dialog).queryByRole('button', { name: 'Закрыть' })).toBeNull();

  fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' });
  fireEvent.keyDown(dialog, { key: 'Escape', code: 'Escape' });
  await user.keyboard('{Escape}');
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(deleteUrls).toHaveLength(1);

  resolveDelete?.(new Response(null, { status: 204 }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(deleteUrls).toHaveLength(1);
});

it('возвращается на предыдущую страницу, если после удаления страница > 1 стала пустой, сохраняя фильтры и pageSize', async () => {
  const user = userEvent.setup();
  let targetDeleted = false;
  const { usersGets } = mockFetch({
    onUsersGet: (page, params) => {
      const pageSize = Number(params.get('pageSize') ?? 15);
      if (page === 1) {
        return {
          items: [activeEmployee],
          total: targetDeleted ? 15 : 16,
          page: 1,
          pageSize,
          pages: targetDeleted ? 1 : 2,
        };
      }
      return {
        items: targetDeleted ? [] : [activeEmployee],
        total: targetDeleted ? 15 : 16,
        page,
        pageSize,
        pages: targetDeleted ? 1 : 2,
      };
    },
    onDelete: () => {
      targetDeleted = true;
      return new Response(null, { status: 204 });
    },
  });
  renderPage('ADMIN');
  await screen.findByText('Петров Пётр');

  await user.click(screen.getByRole('button', { name: '2' }));
  await waitFor(() =>
    expect(usersGets.some((url) => url.searchParams.get('page') === '2')).toBe(
      true,
    ),
  );

  const dialog = await openDeleteModal(user);
  await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));

  await waitFor(() =>
    expect(
      usersGets.at(-1)?.searchParams.get('page'),
    ).toBe('1'),
  );
  expect(usersGets.at(-1)?.searchParams.get('pageSize')).toBe('15');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(await screen.findByText('Сотрудник удалён')).toBeInTheDocument();
});

it('не переключает страницу 1 после удаления записи на ней', async () => {
  const user = userEvent.setup();
  const { usersGets } = mockFetch();
  renderPage('ADMIN');
  await screen.findByText('Петров Пётр');

  const dialog = await openDeleteModal(user);
  await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(usersGets.every((url) => url.searchParams.get('page') === '1')).toBe(
    true,
  );
});

it('оставляет модалку открытой с серверным текстом при 409 и с общей ошибкой при сбое сети', async () => {
  const user = userEvent.setup();
  let mode: 'conflict' | 'network' = 'conflict';
  mockFetch({
    onDelete: () => {
      if (mode === 'conflict') {
        return Response.json(
          { message: 'Нельзя удалить собственную учётную запись' },
          { status: 409 },
        );
      }
      return Promise.reject(new TypeError('Failed to fetch'));
    },
  });
  renderPage('ADMIN');
  await screen.findByText('Петров Пётр');

  const dialog = await openDeleteModal(user);
  await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));
  expect(
    await within(dialog).findByRole('alert'),
  ).toHaveTextContent('Нельзя удалить собственную учётную запись');
  expect(screen.getByRole('dialog')).toBeInTheDocument();

  mode = 'network';
  await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));
  await waitFor(() =>
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      /Не удалось удалить сотрудника/,
    ),
  );
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(screen.queryByText('Сотрудник удалён')).toBeNull();
});

it('при 404 закрывает модалку, обновляет список и показывает уведомление о недоступности', async () => {
  const user = userEvent.setup();
  let deleted = false;
  const { usersGets } = mockFetch({
    onUsersGet: () => {
      const items = deleted ? [selfEmployee] : [selfEmployee, activeEmployee];
      return {
        items,
        total: items.length,
        page: 1,
        pageSize: 15,
        pages: 1,
      };
    },
    onDelete: () => {
      deleted = true;
      return Response.json({ message: 'Сотрудник не найден' }, { status: 404 });
    },
  });
  renderPage('ADMIN');
  await screen.findByText('Петров Пётр');
  const initialGets = usersGets.length;

  const dialog = await openDeleteModal(user);
  await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(
    await screen.findByText('Сотрудник больше недоступен или уже удалён'),
  ).toBeInTheDocument();
  await waitFor(() => expect(usersGets.length).toBeGreaterThan(initialGets));
  await waitFor(() =>
    expect(screen.queryByText('Петров Пётр')).not.toBeInTheDocument(),
  );
  expect(screen.queryByText('Выйти без сохранения изменений?')).toBeNull();
});
