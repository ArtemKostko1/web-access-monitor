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
const selfEmployee = {
  ...activeEmployee,
  id: 11,
  fullName: 'Админов Админ',
  username: 'adminov',
  role: 'ADMIN',
  roleTitle: 'Администратор',
};
const blockedEmployee = {
  ...activeEmployee,
  id: 33,
  fullName: 'Сидоров Сидор',
  username: 'sidorov',
  blocked: true,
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

function mockBaseFetch(
  overrides: {
    me?: unknown;
    onUsersGet?: () => unknown;
    onPatch?: (request: Request) => Promise<Response> | Response;
  } = {},
) {
  const patchRequests: { url: string; body: unknown }[] = [];
  const fetchMock = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path.endsWith('/auth/me'))
      return Response.json(
        'me' in overrides ? overrides.me : { id: 11, role: 'ADMIN' },
      );
    if (path.endsWith('/departments')) return Response.json(departments);
    if (path.endsWith('/roles')) return Response.json(roles);
    if (path.endsWith('/blocked') && request.method === 'PATCH') {
      patchRequests.push({ url: path, body: await request.json() });
      return overrides.onPatch
        ? overrides.onPatch(request)
        : Response.json({ id: 22, blocked: true });
    }
    if (path.endsWith('/users') && request.method === 'GET') {
      const items = overrides.onUsersGet
        ? (overrides.onUsersGet() as unknown[])
        : [selfEmployee, activeEmployee, blockedEmployee];
      return Response.json({
        items,
        total: items.length,
        page: Number(url.searchParams.get('page') ?? 1),
        pageSize: 15,
        pages: Math.max(1, Math.ceil(items.length / 15)),
      });
    }
    return Response.json({});
  });
  vi.stubGlobal('fetch', fetchMock);
  return { patchRequests, fetchMock };
}

function rowFor(name: string): HTMLElement {
  return screen.getByRole('cell', { name }).closest('tr')!;
}

function overlays(): HTMLElement[] {
  return Array.from(
    document.querySelectorAll<HTMLElement>('[class*="Modal-overlay"]'),
  ).filter((el) => el.style.pointerEvents !== 'none');
}

it('показывает кнопку блокировки только на чужих строках для ADMIN с правильными подписями и порядком', async () => {
  mockBaseFetch();
  renderPage('ADMIN');
  await screen.findByText('Петров Пётр');

  const ownRow = rowFor('Админов Админ');
  expect(
    within(ownRow).getByRole('button', { name: 'Изменить' }),
  ).toBeInTheDocument();
  expect(
    within(ownRow).queryByRole('button', { name: 'Заблокировать' }),
  ).not.toBeInTheDocument();

  const otherRow = rowFor('Петров Пётр');
  const labels = within(otherRow)
    .getAllByRole('button')
    .map((b) => b.getAttribute('aria-label'));
  expect(labels).toEqual(['Изменить', 'Заблокировать', 'Удалить']);
  expect(
    within(otherRow).getByRole('button', { name: 'Заблокировать' }),
  ).toHaveAttribute('title', 'Заблокировать');

  const blockedRow = rowFor('Сидоров Сидор');
  expect(
    within(blockedRow).getByRole('button', { name: 'Разблокировать' }),
  ).toHaveAttribute('title', 'Разблокировать');
  expect(
    screen.getByRole('columnheader', { name: 'Действия' }),
  ).toBeInTheDocument();
});

it('устойчиво работает при старом ответе auth/me без id и скрывает действия от ANALYST', async () => {
  mockBaseFetch({ me: { role: 'ADMIN' } });
  renderPage('ADMIN');
  await screen.findByText('Петров Пётр');
  expect(
    within(rowFor('Петров Пётр')).getByRole('button', {
      name: 'Заблокировать',
    }),
  ).toBeInTheDocument();
  cleanup();

  mockBaseFetch();
  renderPage('ANALYST');
  await screen.findByText('Петров Пётр');
  expect(
    screen.queryByRole('columnheader', { name: 'Действия' }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Заблокировать' }),
  ).not.toBeInTheDocument();
});

it('подтверждает блокировку, отменяет без запроса, обновляет строку и подсвечивает заблокированную', async () => {
  let isBlocked = false;
  const { patchRequests } = mockBaseFetch({
    onPatch: async () => {
      isBlocked = true;
      return Response.json({
        id: 22,
        fullName: 'Петров Пётр',
        username: 'petrov',
        role: 'ANALYST',
        blocked: true,
      });
    },
    onUsersGet: () => [
      selfEmployee,
      { ...activeEmployee, blocked: isBlocked },
      blockedEmployee,
    ],
  });
  const user = userEvent.setup();
  renderPage('ADMIN');
  await screen.findByText('Петров Пётр');
  const initialActiveClass = rowFor('Петров Пётр').className;

  await user.click(
    within(rowFor('Петров Пётр')).getByRole('button', {
      name: 'Заблокировать',
    }),
  );
  let dialog = await screen.findByRole('dialog', {
    name: /Блокировка сотрудника/,
  });
  expect(dialog).toHaveTextContent('Петров Пётр');
  expect(dialog).toHaveTextContent('petrov');
  expect(dialog).toHaveTextContent(/сесси/i);

  await user.click(within(dialog).getByRole('button', { name: 'Отмена' }));
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: /Блокировка сотрудника/ }),
    ).not.toBeInTheDocument(),
  );
  expect(patchRequests).toEqual([]);

  await user.click(
    within(rowFor('Петров Пётр')).getByRole('button', {
      name: 'Заблокировать',
    }),
  );
  dialog = await screen.findByRole('dialog', {
    name: /Блокировка сотрудника/,
  });
  await user.click(
    within(dialog).getByRole('button', { name: 'Заблокировать' }),
  );

  expect(
    await screen.findByText('Учётная запись заблокирована'),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: /Блокировка сотрудника/ }),
    ).not.toBeInTheDocument(),
  );
  expect(patchRequests).toEqual([
    { url: '/api/users/22/blocked', body: { blocked: true } },
  ]);
  await waitFor(() =>
    expect(rowFor('Петров Пётр')).toHaveTextContent('Заблокирован'),
  );
  expect(
    within(rowFor('Петров Пётр')).getByRole('button', {
      name: 'Разблокировать',
    }),
  ).toBeInTheDocument();
  const highlightedClass = rowFor('Петров Пётр').className;
  expect(highlightedClass).not.toBe('');
  expect(rowFor('Сидоров Сидор').className).toContain(highlightedClass);
  expect(initialActiveClass).not.toContain(highlightedClass);

  await user.click(
    within(rowFor('Петров Пётр')).getByRole('button', {
      name: 'Разблокировать',
    }),
  );
  const unblockDialog = await screen.findByRole('dialog', {
    name: /Разблокировка сотрудника/,
  });
  expect(unblockDialog).toHaveTextContent('Петров Пётр');
  expect(unblockDialog).toHaveTextContent('petrov');
  expect(unblockDialog).toHaveTextContent(/возобновл|доступ/i);
});

it('подтверждает разблокировку с отправкой blocked:false и уведомлением', async () => {
  let unblocked = false;
  const { patchRequests } = mockBaseFetch({
    onPatch: async () => {
      unblocked = true;
      return Response.json({
        id: 33,
        fullName: 'Сидоров Сидор',
        username: 'sidorov',
        role: 'ANALYST',
        blocked: false,
      });
    },
    onUsersGet: () => [
      unblocked ? { ...blockedEmployee, blocked: false } : blockedEmployee,
    ],
  });
  const user = userEvent.setup();
  renderPage('ADMIN');
  await screen.findByText('Сидоров Сидор');
  expect(rowFor('Сидоров Сидор').className).not.toBe('');

  await user.click(
    within(rowFor('Сидоров Сидор')).getByRole('button', {
      name: 'Разблокировать',
    }),
  );
  const dialog = await screen.findByRole('dialog', {
    name: /Разблокировка сотрудника/,
  });
  await user.click(
    within(dialog).getByRole('button', { name: 'Разблокировать' }),
  );

  expect(
    await screen.findByText('Учётная запись разблокирована'),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: /Разблокировка сотрудника/ }),
    ).not.toBeInTheDocument(),
  );
  expect(patchRequests).toEqual([
    { url: '/api/users/33/blocked', body: { blocked: false } },
  ]);
  await waitFor(() =>
    expect(rowFor('Сидоров Сидор')).toHaveTextContent('Активен'),
  );
});

it('блокирует повторную отправку и закрытие окна и кнопку строки во время запроса', async () => {
  let resolvePatch!: (response: Response) => void;
  const { patchRequests } = mockBaseFetch({
    onPatch: () =>
      new Promise<Response>((resolve) => {
        resolvePatch = resolve;
      }),
  });
  const user = userEvent.setup();
  renderPage('ADMIN');
  await screen.findByText('Петров Пётр');

  await user.click(
    within(rowFor('Петров Пётр')).getByRole('button', {
      name: 'Заблокировать',
    }),
  );
  const dialog = await screen.findByRole('dialog', {
    name: /Блокировка сотрудника/,
  });
  await user.click(
    within(dialog).getByRole('button', { name: 'Заблокировать' }),
  );

  await waitFor(() =>
    expect(
      within(dialog).getByRole('button', { name: 'Отмена' }),
    ).toBeDisabled(),
  );
  expect(
    within(dialog).queryByRole('button', { name: 'Закрыть' }),
  ).not.toBeInTheDocument();
  expect(
    within(rowFor('Петров Пётр')).getByRole('button', {
      name: 'Заблокировать',
    }),
  ).toBeDisabled();

  await user.keyboard('{Escape}');
  fireEvent.click(overlays().at(-1)!);
  await user.click(
    within(dialog).getByRole('button', { name: 'Заблокировать' }),
  );
  expect(
    screen.getByRole('dialog', { name: /Блокировка сотрудника/ }),
  ).toBeInTheDocument();
  expect(patchRequests).toHaveLength(1);

  resolvePatch(Response.json({ id: 22, blocked: true }));
  expect(
    await screen.findByText('Учётная запись заблокирована'),
  ).toBeInTheDocument();
});

it('показывает 409 и сетевую ошибку внутри модалки с возможностью повторить', async () => {
  let attempts = 0;
  mockBaseFetch({
    onPatch: async () => {
      attempts += 1;
      if (attempts === 1)
        return Response.json(
          {
            message:
              'Нельзя удалить, заблокировать или понизить роль последнего активного администратора',
          },
          { status: 409 },
        );
      if (attempts === 2) throw new TypeError('Network error');
      return Response.json({ id: 22, blocked: true });
    },
  });
  const user = userEvent.setup();
  renderPage('ADMIN');
  await screen.findByText('Петров Пётр');
  await user.click(
    within(rowFor('Петров Пётр')).getByRole('button', {
      name: 'Заблокировать',
    }),
  );
  const dialog = await screen.findByRole('dialog', {
    name: /Блокировка сотрудника/,
  });

  await user.click(
    within(dialog).getByRole('button', { name: 'Заблокировать' }),
  );
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'Нельзя удалить, заблокировать или понизить роль последнего активного администратора',
  );
  expect(dialog).toBeInTheDocument();

  await user.click(
    within(dialog).getByRole('button', { name: 'Заблокировать' }),
  );
  await waitFor(() =>
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/Не удалось/),
  );
  expect(attempts).toBe(2);

  await user.click(
    within(dialog).getByRole('button', { name: 'Заблокировать' }),
  );
  expect(
    await screen.findByText('Учётная запись заблокирована'),
  ).toBeInTheDocument();
  expect(attempts).toBe(3);
});

it('при 404 закрывает модалку, обновляет список и показывает уведомление', async () => {
  let usersCalls = 0;
  mockBaseFetch({
    onPatch: async () =>
      Response.json({ message: 'Сотрудник не найден' }, { status: 404 }),
    onUsersGet: () => {
      usersCalls += 1;
      return usersCalls === 1 ? [activeEmployee] : [];
    },
  });
  const user = userEvent.setup();
  renderPage('ADMIN');
  await screen.findByText('Петров Пётр');
  await user.click(
    within(rowFor('Петров Пётр')).getByRole('button', {
      name: 'Заблокировать',
    }),
  );
  const dialog = await screen.findByRole('dialog', {
    name: /Блокировка сотрудника/,
  });
  await user.click(
    within(dialog).getByRole('button', { name: 'Заблокировать' }),
  );

  expect(
    await screen.findByText('Сотрудник больше недоступен или уже удалён'),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: /Блокировка сотрудника/ }),
    ).not.toBeInTheDocument(),
  );
  await waitFor(() => expect(usersCalls).toBeGreaterThanOrEqual(2));
  expect(await screen.findByText('Данные отсутствуют')).toBeInTheDocument();
});
