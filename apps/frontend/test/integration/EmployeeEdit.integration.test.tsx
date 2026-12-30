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
import { baseApi, SERVER_UNAVAILABLE } from '../../src/api/base-api';
import { EmployeesPage } from '../../src/pages/EmployeesPage/EmployeesPage';

const departments = [
  { id: 7, name: 'Разработка' },
  { id: 9, name: 'Поддержка' },
];
const roles = [
  { code: 'ADMIN', title: 'Администратор' },
  { code: 'ANALYST', title: 'Аналитик' },
  { code: 'EMPLOYEE', title: 'Сотрудник' },
];
const baseEmployee = {
  id: 11,
  fullName: 'Иван Иванов',
  username: 'ivanov',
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

async function openEdit(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByText('Иван Иванов');
  await user.click(screen.getByRole('button', { name: 'Изменить' }));
  return screen.findByRole('dialog', { name: 'Редактирование сотрудника' });
}

function overlays(): HTMLElement[] {
  return Array.from(
    document.querySelectorAll<HTMLElement>('[class*="Modal-overlay"]'),
  ).filter((el) => el.style.pointerEvents !== 'none');
}

it('показывает последний столбец Действия только администратору без выделения строки по клику', async () => {
  const fetchMock = vi.fn(async (request: Request) => {
    const path = new URL(request.url).pathname;
    if (path.endsWith('/auth/me'))
      return Response.json({ id: 11, role: 'ADMIN' });
    if (path.endsWith('/departments')) return Response.json(departments);
    if (path.endsWith('/roles')) return Response.json(roles);
    return Response.json({
      items: [baseEmployee],
      total: 1,
      page: 1,
      pageSize: 15,
      pages: 1,
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  const user = userEvent.setup();
  const { unmount } = renderPage('ADMIN');
  const dialog = await openEdit(user);
  const table = screen.getByRole('table');
  const headers = within(table).getAllByRole('columnheader');
  expect(headers.at(-1)).toHaveTextContent('Действия');
  expect(within(headers.at(-1)!).queryByRole('button')).not.toBeInTheDocument();
  expect(headers.at(-1)).not.toHaveAttribute('aria-sort');
  expect(screen.queryByRole('button', { name: 'Заблокировать' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Удалить' })).toBeNull();
  const row = screen.getByRole('cell', { name: 'Иван Иванов' }).closest('tr')!;
  expect(row).toHaveAttribute('aria-selected', 'false');
  expect(dialog).toBeInTheDocument();
  unmount();

  renderPage('ANALYST');
  expect(await screen.findByText('Иван Иванов')).toBeInTheDocument();
  expect(
    screen.queryByRole('columnheader', { name: 'Действия' }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Изменить' }),
  ).not.toBeInTheDocument();
});

it('предзаполняет форму и сохраняет правки с PATCH, уведомлением и прежним контекстом списка', async () => {
  const patchBodies: unknown[] = [];
  const userUrls: URL[] = [];
  let saved = false;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      const path = url.pathname;
      if (path.endsWith('/departments')) return Response.json(departments);
      if (path.endsWith('/roles')) return Response.json(roles);
      if (request.method === 'PATCH') {
        patchBodies.push(await request.json());
        saved = true;
        return Response.json({
          id: 11,
          fullName: 'Петров Пётр',
          username: 'ivanov',
          role: 'EMPLOYEE',
          blocked: false,
        });
      }
      userUrls.push(url);
      return Response.json({
        items: saved
          ? [
              {
                ...baseEmployee,
                fullName: 'Петров Пётр',
                departmentId: 9,
                department: 'Поддержка',
                role: 'EMPLOYEE',
                roleTitle: 'Сотрудник',
              },
            ]
          : [baseEmployee],
        total: 40,
        page: Number(url.searchParams.get('page') ?? 1),
        pageSize: 15,
        pages: 3,
      });
    }),
  );
  const user = userEvent.setup();
  renderPage('ADMIN');

  await screen.findByText('Иван Иванов');
  await user.click(screen.getByRole('button', { name: /Логин/ }));
  await user.type(screen.getByRole('textbox', { name: 'ФИО' }), 'Иван');
  await user.click(await screen.findByRole('button', { name: '2' }));
  await vi.waitFor(() =>
    expect(userUrls.at(-1)?.searchParams.get('page')).toBe('2'),
  );

  const dialog = await openEdit(user);
  expect(within(dialog).getByLabelText('ФИО')).toHaveValue('Иван Иванов');
  expect(within(dialog).getByLabelText('Логин')).toHaveValue('ivanov');
  expect(within(dialog).getByLabelText('Логин')).toHaveAttribute('readonly');
  expect(within(dialog).getByLabelText('Подразделение')).toHaveValue(
    'Разработка',
  );
  expect(within(dialog).getByLabelText('Роль')).toHaveValue('Аналитик');

  const fullName = within(dialog).getByLabelText('ФИО');
  await user.clear(fullName);
  await user.type(fullName, '  Петров Пётр  ');

  const department = within(dialog).getByLabelText('Подразделение');
  department.focus();
  await user.keyboard('{ArrowDown}');
  await user.keyboard('{Control>}a{/Control}{Backspace}');
  await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
  expect(department).toHaveValue('Поддержка');

  const role = within(dialog).getByLabelText('Роль');
  role.focus();
  await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
  expect(role).toHaveValue('Сотрудник');

  await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
  expect(await screen.findByText('Сотрудник изменён')).toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: 'Редактирование сотрудника' }),
    ).not.toBeInTheDocument(),
  );
  expect(screen.queryByText('Выйти без сохранения изменений?')).toBeNull();
  expect(patchBodies).toEqual([
    { fullName: 'Петров Пётр', departmentId: 9, role: 'EMPLOYEE' },
  ]);
  await screen.findByText('Петров Пётр');
  await vi.waitFor(() => {
    const last = userUrls.at(-1)!;
    expect(last.searchParams.get('page')).toBe('2');
    expect(last.searchParams.get('fullName')).toBe('Иван');
    expect(last.searchParams.get('sortBy')).toBe('username');
    expect(last.searchParams.get('order')).toBe('asc');
  });
});

it('отклоняет некорректное ФИО на клиенте без отправки запроса', async () => {
  const patchBodies: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith('/departments')) return Response.json(departments);
      if (path.endsWith('/roles')) return Response.json(roles);
      if (request.method === 'PATCH') {
        patchBodies.push(await request.json());
        return Response.json({});
      }
      return Response.json({
        items: [baseEmployee],
        total: 1,
        page: 1,
        pageSize: 15,
        pages: 1,
      });
    }),
  );
  const user = userEvent.setup();
  renderPage('ADMIN');
  const dialog = await openEdit(user);
  const fullName = within(dialog).getByLabelText('ФИО');

  await user.clear(fullName);
  await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
  expect(
    await within(dialog).findByText('ФИО обязательно'),
  ).toBeInTheDocument();

  for (const invalid of ['Иван\nПетров', 'Иван\n', 'а'.repeat(151)]) {
    Object.defineProperty(fullName, 'value', {
      configurable: true,
      writable: true,
      value: invalid,
    });
    fireEvent.change(fullName, { target: { value: invalid } });
    await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
    expect(
      await within(dialog).findByText(
        invalid.includes('\n')
          ? 'ФИО должно быть одной строкой'
          : 'ФИО не должно превышать 150 символов',
      ),
    ).toBeInTheDocument();
  }
  Reflect.deleteProperty(fullName, 'value');
  expect(patchBodies).toEqual([]);

  const padded = `  ${'а'.repeat(150)}  `;
  fireEvent.change(fullName, { target: { value: padded } });
  await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
  await vi.waitFor(() =>
    expect(patchBodies).toEqual([
      { fullName: 'а'.repeat(150), departmentId: 7, role: 'ANALYST' },
    ]),
  );
});

type CloseMethod = 'button' | 'cancel' | 'escape' | 'outside';

async function closeDialog(method: CloseMethod, dialog: HTMLElement) {
  if (method === 'button')
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Закрыть' }),
    );
  else if (method === 'cancel')
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Отмена' }),
    );
  else if (method === 'escape') await userEvent.keyboard('{Escape}');
  else fireEvent.click(overlays().at(-1)!);
}

it.each<CloseMethod>(['button', 'cancel', 'escape', 'outside'])(
  'подтверждает отказ от изменений редактирования при закрытии через %s',
  async (method) => {
    const patches: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (request: Request) => {
        const path = new URL(request.url).pathname;
        if (path.endsWith('/departments')) return Response.json(departments);
        if (path.endsWith('/roles')) return Response.json(roles);
        if (request.method === 'PATCH') {
          patches.push(1);
          return Response.json({});
        }
        return Response.json({
          items: [baseEmployee],
          total: 1,
          page: 1,
          pageSize: 15,
          pages: 1,
        });
      }),
    );
    const user = userEvent.setup();
    renderPage('ADMIN');
    const dialog = await openEdit(user);
    const fullName = within(dialog).getByLabelText('ФИО');
    await user.type(fullName, ' Петров');

    await closeDialog(method, dialog);
    expect(
      await screen.findByText('Выйти без сохранения изменений?'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Остаться' }));
    await waitFor(() =>
      expect(
        screen.queryByText('Выйти без сохранения изменений?'),
      ).not.toBeInTheDocument(),
    );
    expect(
      within(
        screen.getByRole('dialog', { name: 'Редактирование сотрудника' }),
      ).getByLabelText('ФИО'),
    ).toHaveValue('Иван Иванов Петров');

    await closeDialog(
      method,
      screen.getByRole('dialog', { name: 'Редактирование сотрудника' }),
    );
    await screen.findByText('Выйти без сохранения изменений?');
    await user.click(screen.getByRole('button', { name: 'Выйти' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Редактирование сотрудника' }),
      ).not.toBeInTheDocument(),
    );
    expect(patches).toEqual([]);
  },
);

it.each<CloseMethod>(['button', 'cancel', 'escape', 'outside'])(
  'закрывает неизменённую форму редактирования без предупреждения (%s) и при правке только пробелов',
  async (method) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (request: Request) => {
        const path = new URL(request.url).pathname;
        if (path.endsWith('/departments')) return Response.json(departments);
        if (path.endsWith('/roles')) return Response.json(roles);
        return Response.json({
          items: [baseEmployee],
          total: 1,
          page: 1,
          pageSize: 15,
          pages: 1,
        });
      }),
    );
    const user = userEvent.setup();
    renderPage('ADMIN');
    const dialog = await openEdit(user);
    await closeDialog(method, dialog);
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Редактирование сотрудника' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByText('Выйти без сохранения изменений?')).toBeNull();

    if (method === 'cancel') {
      const again = await openEdit(user);
      await user.type(within(again).getByLabelText('ФИО'), '   ');
      await closeDialog('cancel', again);
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: 'Редактирование сотрудника' }),
        ).not.toBeInTheDocument(),
      );
      expect(screen.queryByText('Выйти без сохранения изменений?')).toBeNull();
    }
  },
);

it('не позволяет закрыть модальное окно во время сохранения', async () => {
  let resolvePatch!: (response: Response) => void;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith('/departments')) return Response.json(departments);
      if (path.endsWith('/roles')) return Response.json(roles);
      if (request.method === 'PATCH')
        return new Promise<Response>((resolve) => {
          resolvePatch = resolve;
        });
      return Response.json({
        items: [baseEmployee],
        total: 1,
        page: 1,
        pageSize: 15,
        pages: 1,
      });
    }),
  );
  const user = userEvent.setup();
  renderPage('ADMIN');
  const dialog = await openEdit(user);
  await user.type(within(dialog).getByLabelText('ФИО'), ' Новое');
  await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));

  await waitFor(() =>
    expect(
      within(dialog).getByRole('button', { name: 'Отмена' }),
    ).toBeDisabled(),
  );
  expect(
    within(dialog).queryByRole('button', { name: 'Закрыть' }),
  ).not.toBeInTheDocument();
  await user.keyboard('{Escape}');
  fireEvent.click(overlays().at(-1)!);
  expect(screen.queryByText('Выйти без сохранения изменений?')).toBeNull();
  expect(within(dialog).getByLabelText('ФИО')).toBeInTheDocument();

  resolvePatch(Response.json({ id: 11, fullName: 'Иван Иванов Новое' }));
  expect(await screen.findByText('Сотрудник изменён')).toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: 'Редактирование сотрудника' }),
    ).not.toBeInTheDocument(),
  );
});

it('показывает ошибки 400, 409 и сети внутри модалки без потери введённых данных', async () => {
  let attempts = 0;
  const unavailable = vi.fn();
  window.addEventListener(SERVER_UNAVAILABLE, unavailable);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith('/departments')) return Response.json(departments);
      if (path.endsWith('/roles')) return Response.json(roles);
      if (request.method === 'PATCH') {
        attempts++;
        if (attempts === 1)
          return Response.json(
            { message: 'Подразделение не найдено' },
            { status: 400 },
          );
        if (attempts === 2)
          return Response.json(
            { message: ['ФИО обязательно', 'ФИО должно быть одной строкой'] },
            { status: 400 },
          );
        if (attempts === 3)
          return Response.json(
            {
              message:
                'Нельзя удалить, заблокировать или понизить роль последнего активного администратора',
            },
            { status: 409 },
          );
        throw new TypeError('Network error');
      }
      return Response.json({
        items: [baseEmployee],
        total: 1,
        page: 1,
        pageSize: 15,
        pages: 1,
      });
    }),
  );
  const user = userEvent.setup();
  renderPage('ADMIN');
  const dialog = await openEdit(user);
  await user.clear(within(dialog).getByLabelText('ФИО'));
  await user.type(within(dialog).getByLabelText('ФИО'), 'Новое ФИО');

  await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
  expect(
    await within(dialog).findByText('Подразделение не найдено'),
  ).toBeInTheDocument();
  expect(within(dialog).getByLabelText('Подразделение')).toHaveAttribute(
    'aria-invalid',
    'true',
  );

  await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'ФИО обязательно. ФИО должно быть одной строкой',
  );

  await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'Нельзя удалить, заблокировать или понизить роль последнего активного администратора',
  );

  await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    /Не удалось изменить сотрудника/,
  );
  expect(within(dialog).getByLabelText('ФИО')).toHaveValue('Новое ФИО');
  expect(unavailable).not.toHaveBeenCalled();
  window.removeEventListener(SERVER_UNAVAILABLE, unavailable);
});

it('при 404 закрывает модалку редактирования, обновляет список и показывает уведомление', async () => {
  let userGetCount = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith('/auth/me')) return Response.json({ role: 'ADMIN' });
      if (path.endsWith('/departments')) return Response.json(departments);
      if (path.endsWith('/roles')) return Response.json(roles);
      if (request.method === 'PATCH')
        return Response.json(
          { message: 'Сотрудник не найден' },
          { status: 404 },
        );
      userGetCount++;
      return Response.json({
        items: userGetCount === 1 ? [baseEmployee] : [],
        total: userGetCount === 1 ? 1 : 0,
        page: 1,
        pageSize: 15,
        pages: 1,
      });
    }),
  );
  const user = userEvent.setup();
  renderPage('ADMIN');
  const dialog = await openEdit(user);
  await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));

  expect(
    await screen.findByText('Сотрудник больше недоступен или уже удалён'),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: 'Редактирование сотрудника' }),
    ).not.toBeInTheDocument(),
  );
  expect(userGetCount).toBeGreaterThanOrEqual(2);
  expect(screen.queryByText('Выйти без сохранения изменений?')).toBeNull();
});

it.each(['departments', 'roles'])(
  'отключает селект и позволяет повторить загрузку справочника %s после ошибки',
  async (failedPath) => {
    let failing = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (request: Request) => {
        const path = new URL(request.url).pathname;
        if (path.endsWith(`/${failedPath}`) && failing)
          return new Response(null, { status: 503 });
        if (path.endsWith('/departments')) return Response.json(departments);
        if (path.endsWith('/roles')) return Response.json(roles);
        return Response.json({
          items: [baseEmployee],
          total: 1,
          page: 1,
          pageSize: 15,
          pages: 1,
        });
      }),
    );
    const user = userEvent.setup();
    renderPage('ADMIN');
    const dialog = await openEdit(user);
    const label = failedPath === 'departments' ? 'Подразделение' : 'Роль';
    const retryName =
      failedPath === 'departments'
        ? 'Повторить загрузку подразделений'
        : 'Повторить загрузку ролей';
    await within(dialog).findByRole('button', { name: retryName });
    expect(within(dialog).getByLabelText(label)).toBeDisabled();
    failing = false;
    await user.click(within(dialog).getByRole('button', { name: retryName }));
    await waitFor(() =>
      expect(within(dialog).getByLabelText(label)).toBeEnabled(),
    );
    expect(within(dialog).getByLabelText('ФИО')).toHaveValue('Иван Иванов');
  },
);
