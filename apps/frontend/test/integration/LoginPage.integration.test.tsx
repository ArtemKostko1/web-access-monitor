// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { MantineProvider } from '@mantine/core';
import { configureStore } from '@reduxjs/toolkit';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { useState } from 'react';
import { LoginPage } from '../../src/pages/LoginPage/LoginPage';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../../src/app/App';
import { baseApi } from '../../src/api/base-api';

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }),
});
function LoginHarness() {
  const [token, setToken] = useState<string | null>(null);
  return token ? (
    <h1>Нет доступных разделов</h1>
  ) : (
    <LoginPage onLogin={setToken} />
  );
}
function showApp(restore = false) {
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider>{restore ? <App /> : <LoginHarness />}</MantineProvider>
    </Provider>,
  );
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('восстанавливает сессию после входа и повторного запуска приложения', async () => {
  let hasRefreshCookie = false;
  const fetch = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    if (url.pathname === '/api/auth/me')
      return new Response(JSON.stringify({ role: 'EMPLOYEE' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    if (request.method !== 'POST' || request.credentials !== 'same-origin') {
      return new Response(null, { status: 401 });
    }
    if (url.pathname === '/api/auth/login') {
      const credentials = await request.json();
      if (
        credentials.username !== 'admin' ||
        credentials.password !== 'secret'
      ) {
        return new Response(null, { status: 401 });
      }
      hasRefreshCookie = true;
      return new Response(JSON.stringify({ accessToken: 'initial' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.pathname === '/api/auth/refresh' && hasRefreshCookie) {
      return new Response(JSON.stringify({ accessToken: 'restored' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(null, { status: 401 });
  });
  vi.stubGlobal('fetch', fetch);
  showApp(true);
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Имя пользователя'), 'admin');
  await user.type(screen.getByLabelText('Пароль'), 'secret');
  await user.click(screen.getByRole('button', { name: 'Войти' }));
  expect(
    await screen.findByRole('heading', { name: 'Нет доступных разделов' }),
  ).toBeInTheDocument();

  cleanup();
  showApp(true);
  expect(
    await screen.findByRole('heading', { name: 'Нет доступных разделов' }),
  ).toBeInTheDocument();
  const sessionCalls = fetch.mock.calls.filter(
    ([request]) => new URL(request.url).pathname !== '/api/auth/me',
  );
  expect(sessionCalls).toHaveLength(3);
  const request = sessionCalls[2][0];
  expect(request.url).toMatch(/\/api\/auth\/refresh$/);
  expect(request.headers.get('x-requested-with')).toBe('XMLHttpRequest');
  expect(window.localStorage.length).toBe(0);
  expect(window.sessionStorage.length).toBe(0);
});

it('показывает вход при недействительной сессии', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 401 })),
  );
  showApp(true);
  expect(
    await screen.findByRole('heading', { name: 'Вход' }),
  ).toBeInTheDocument();
});

it('не объявляет сессию недействительной при недоступности сервера', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new TypeError('network');
    }),
  );
  showApp(true);
  expect(
    await screen.findByText('Не удалось связаться с сервером'),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole('heading', { name: 'Вход' }),
  ).not.toBeInTheDocument();
});

it('показывает ошибки обязательных полей без отправки запроса', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  showApp();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Войти' }));
  expect(await screen.findAllByText('Обязательное поле')).toHaveLength(2);
  expect(fetch).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText('Имя пользователя'), 'admin');
  await waitFor(() =>
    expect(screen.getAllByText('Обязательное поле')).toHaveLength(1),
  );
});

it('отправляет очищенные данные и открывает главную страницу', async () => {
  let body: unknown;
  const fetch = vi.fn(async (request: Request) => {
    body = await request.json();
    return new Response(
      JSON.stringify({ accessToken: 'access', refreshToken: 'refresh' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  });
  vi.stubGlobal('fetch', fetch);
  showApp();
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Имя пользователя'), ' admin ');
  await user.type(screen.getByLabelText('Пароль'), ' secret ');
  await user.click(screen.getByRole('button', { name: 'Войти' }));
  expect(
    await screen.findByRole('heading', { name: 'Нет доступных разделов' }),
  ).toBeInTheDocument();
  expect(body).toEqual({ username: 'admin', password: 'secret' });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('показывает ошибку сервера и сохраняет введённые данные', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify({ message: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
    ),
  );
  showApp();
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Имя пользователя'), 'admin');
  await user.type(screen.getByLabelText('Пароль'), 'badpass');
  await user.click(screen.getByRole('button', { name: 'Войти' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Неверные данные пользователя',
  );
  expect(screen.getByLabelText('Имя пользователя')).toHaveValue('admin');
  expect(screen.getByLabelText('Пароль')).toHaveValue('badpass');
  await user.type(screen.getByLabelText('Пароль'), '1');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('разрешает показать пароль и ограничивает длину ввода', async () => {
  showApp();
  const user = userEvent.setup();
  const username = screen.getByLabelText('Имя пользователя');
  const password = screen.getByLabelText('Пароль');
  expect(password).toHaveAttribute('type', 'password');
  await user.click(
    screen.getByRole('button', { name: 'Показать или скрыть пароль' }),
  );
  expect(password).toHaveAttribute('type', 'text');
  await user.click(username);
  await user.paste('a'.repeat(80));
  await user.click(password);
  await user.paste('b'.repeat(80));
  expect(username).toHaveValue('a'.repeat(64));
  expect(password).toHaveValue('b'.repeat(72));
});

it('сохраняет форму при сетевой ошибке', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new TypeError('network');
    }),
  );
  showApp();
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Имя пользователя'), 'admin');
  await user.type(screen.getByLabelText('Пароль'), 'secret');
  await user.click(screen.getByRole('button', { name: 'Войти' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Не удалось связаться с сервером',
  );
  expect(screen.getByLabelText('Пароль')).toHaveValue('secret');
});

it('не допускает повторную отправку во время входа', async () => {
  let finish: (value: Response) => void = () => {};
  const fetch = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
  );
  vi.stubGlobal('fetch', fetch);
  showApp();
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Имя пользователя'), 'admin');
  await user.type(screen.getByLabelText('Пароль'), 'secret');
  await user.click(screen.getByRole('button', { name: 'Войти' }));
  expect(screen.getByRole('button', { name: 'Войти' })).toBeDisabled();
  expect(fetch).toHaveBeenCalledTimes(1);
  finish(
    new Response(
      JSON.stringify({ accessToken: 'access', refreshToken: 'refresh' }),
      { headers: { 'Content-Type': 'application/json' } },
    ),
  );
  expect(
    await screen.findByRole('heading', { name: 'Нет доступных разделов' }),
  ).toBeInTheDocument();
});

it('отклоняет состоящие из пробелов поля и пароль длиннее 72 байт', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  showApp();
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Имя пользователя'), '   ');
  await user.type(screen.getByLabelText('Пароль'), '   ');
  await user.click(screen.getByRole('button', { name: 'Войти' }));
  expect(await screen.findAllByText('Обязательное поле')).toHaveLength(2);
  await user.clear(screen.getByLabelText('Имя пользователя'));
  await user.type(screen.getByLabelText('Имя пользователя'), 'admin');
  await user.clear(screen.getByLabelText('Пароль'));
  await user.type(screen.getByLabelText('Пароль'), 'я'.repeat(37));
  await user.click(screen.getByRole('button', { name: 'Войти' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Неверные данные пользователя',
  );
  expect(fetch).not.toHaveBeenCalled();
});

it('центрирует форму в области высотой не менее высоты экрана', () => {
  showApp();
  const main = screen.getByRole('main');
  expect(main).toHaveClass('login-page');
  expect(main).toHaveAttribute(
    'style',
    expect.stringContaining('min-height: 100vh'),
  );
  expect(main).toContainElement(screen.getByRole('button', { name: 'Войти' }));
});

it('ограничивает набор текста и снова скрывает показанный пароль', async () => {
  showApp();
  const user = userEvent.setup();
  const username = screen.getByLabelText('Имя пользователя');
  const password = screen.getByLabelText('Пароль');
  await user.type(username, 'a'.repeat(65));
  await user.type(password, 'b'.repeat(73));
  expect(username).toHaveValue('a'.repeat(64));
  expect(password).toHaveValue('b'.repeat(72));
  const toggle = screen.getByRole('button', {
    name: 'Показать или скрыть пароль',
  });
  await user.click(toggle);
  expect(password).toHaveAttribute('type', 'text');
  await user.click(toggle);
  expect(password).toHaveAttribute('type', 'password');
});

it('показывает блокировку по ответу API под кнопкой входа', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            statusCode: 403,
            code: 'ACCOUNT_BLOCKED',
            message: 'Учётная запись заблокирована',
          }),
          {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
    ),
  );
  showApp();
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Имя пользователя'), 'blocked');
  await user.type(screen.getByLabelText('Пароль'), 'validPassword');
  await user.click(screen.getByRole('button', { name: 'Войти' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Учётная запись заблокирована',
  );
  expect(screen.getByLabelText('Пароль')).toHaveValue('validPassword');
});

it('очищает общую ошибку при повторной отправке', async () => {
  let finish: (value: Response) => void = () => {};
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    .mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    );
  vi.stubGlobal('fetch', fetch);
  showApp();
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Имя пользователя'), 'admin');
  await user.type(screen.getByLabelText('Пароль'), 'incorrect');
  await user.click(screen.getByRole('button', { name: 'Войти' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Неверные данные пользователя',
  );
  await user.click(screen.getByRole('button', { name: 'Войти' }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  finish(
    new Response(JSON.stringify({ message: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Неверные данные пользователя',
  );
});

it('показывает причину при подтверждённом истечении сессии', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            statusCode: 401,
            code: 'SESSION_INACTIVE',
            message: 'Inactive',
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        ),
    ),
  );
  showApp(true);
  expect(
    await screen.findByText('Сеанс завершён из-за неактивности. Войдите снова'),
  ).toBeInTheDocument();
});

it('сообщает серверу о действиях и не считает фоновую проверку активностью', async () => {
  const fetch = vi.fn(
    async (request: Request) =>
      new Response(JSON.stringify({ accessToken: 'token' }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'X-Test-Method': request.method,
        },
      }),
  );
  vi.stubGlobal('fetch', fetch);
  let tick: (() => void) | undefined;
  const original = window.setInterval;
  vi.spyOn(window, 'setInterval').mockImplementation(
    (handler, timeout, ...args) => {
      if (timeout === 30000) {
        tick = handler as () => void;
        return original(() => {}, 30000) as unknown as NodeJS.Timeout;
      }
      return original(handler, timeout, ...args) as unknown as NodeJS.Timeout;
    },
  );
  showApp(true);
  await screen.findByRole('heading', { name: 'Нет доступных разделов' });
  await waitFor(() => expect(tick).toBeDefined());
  const sessionCalls = () =>
    fetch.mock.calls.filter(
      ([request]) => new URL(request.url).pathname !== '/api/auth/me',
    );
  tick?.();
  await waitFor(() => expect(sessionCalls()).toHaveLength(2));
  expect(new URL(sessionCalls()[1][0].url).pathname).toBe('/api/auth/refresh');
  for (const [index, event] of [
    () => fireEvent.click(window),
    () => fireEvent.keyDown(window),
    () => fireEvent.scroll(window),
  ].entries()) {
    await new Promise((resolve) => setTimeout(resolve, 30));
    event();
    tick?.();
    await waitFor(() => expect(sessionCalls()).toHaveLength(index + 3));
    expect(new URL(sessionCalls()[index + 2][0].url).pathname).toBe(
      '/api/auth/activity',
    );
  }
});

it('не показывает прежнюю причину при недействительности новой сессии', async () => {
  let first = true;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      if (new URL(request.url).pathname === '/api/auth/login')
        return new Response(JSON.stringify({ accessToken: 'new-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      if (new URL(request.url).pathname === '/api/auth/me')
        return new Response(JSON.stringify({ role: 'EMPLOYEE' }), {
          headers: { 'Content-Type': 'application/json' },
        });
      const code = first ? 'SESSION_INACTIVE' : 'INVALID_SESSION';
      first = false;
      return new Response(JSON.stringify({ code }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  );
  let tick: (() => void) | undefined;
  const original = window.setInterval;
  vi.spyOn(window, 'setInterval').mockImplementation(
    (handler, timeout, ...args) => {
      if (timeout === 30000) {
        tick = handler as () => void;
        return original(() => {}, 30000) as unknown as NodeJS.Timeout;
      }
      return original(handler, timeout, ...args) as unknown as NodeJS.Timeout;
    },
  );
  showApp(true);
  expect(
    await screen.findByText('Сеанс завершён из-за неактивности. Войдите снова'),
  ).toBeInTheDocument();
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Имя пользователя'), 'admin');
  await user.type(screen.getByLabelText('Пароль'), 'secret');
  await user.click(screen.getByRole('button', { name: 'Войти' }));
  await screen.findByRole('heading', { name: 'Нет доступных разделов' });
  await waitFor(() => expect(tick).toBeDefined());
  tick?.();
  await screen.findByRole('heading', { name: 'Вход' });
  expect(
    screen.queryByText('Сеанс завершён из-за неактивности. Войдите снова'),
  ).not.toBeInTheDocument();
});

it('согласует одновременное восстановление общей сессии во вкладках', async () => {
  let releaseFirst!: () => void;
  const firstResponse = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });
  let queue = Promise.resolve();
  const request = vi.fn((_name: string, callback: () => Promise<unknown>) => {
    const result = queue.then(callback);
    queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  });
  vi.stubGlobal(
    'navigator',
    Object.assign(Object.create(navigator), { locks: { request } }),
  );
  let calls = 0;
  const fetch = vi.fn(async (request: Request) => {
    if (new URL(request.url).pathname === '/api/auth/me')
      return new Response(JSON.stringify({ role: 'EMPLOYEE' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    expect(new URL(request.url).pathname).toBe('/api/auth/refresh');
    calls++;
    if (calls === 1) await firstResponse;
    return new Response(JSON.stringify({ accessToken: 'token' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetch);
  showApp(true);
  showApp(true);
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(fetch).toHaveBeenCalledTimes(1);
  releaseFirst();
  await waitFor(() => expect(calls).toBe(2));
  await waitFor(() =>
    expect(
      screen.getAllByRole('heading', { name: 'Нет доступных разделов' }),
    ).toHaveLength(2),
  );
});

it('выход возвращает вкладки общей сессии на страницу входа', async () => {
  const channels = new Set<{
    onmessage: ((event: MessageEvent) => void) | null;
  }>();
  class Channel {
    onmessage: ((event: MessageEvent) => void) | null = null;
    constructor() {
      channels.add(this);
    }
    postMessage(data: unknown) {
      for (const channel of channels)
        if (channel !== this) channel.onmessage?.({ data } as MessageEvent);
    }
    close() {
      channels.delete(this);
    }
  }
  vi.stubGlobal('BroadcastChannel', Channel);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) =>
      new URL(request.url).pathname.endsWith('/logout')
        ? new Response(null, { status: 204 })
        : new Response(JSON.stringify({ accessToken: 'token' }), {
            headers: { 'Content-Type': 'application/json' },
          }),
    ),
  );
  showApp(true);
  showApp(true);
  await waitFor(() =>
    expect(
      screen.getAllByRole('heading', { name: 'Нет доступных разделов' }),
    ).toHaveLength(2),
  );
  await userEvent.click(screen.getAllByRole('button', { name: 'Выйти' })[0]);
  await waitFor(() =>
    expect(screen.getAllByRole('heading', { name: 'Вход' })).toHaveLength(2),
  );
});

it('игнорирует ошибку одновременного выхода после уведомления другой вкладки', async () => {
  vi.stubGlobal('BroadcastChannel', undefined);
  const token = `x.${btoa(JSON.stringify({ sid: 'session-one' }))}.x`;
  let finishLogout!: (response: Response) => void;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      if (new URL(request.url).pathname.endsWith('/logout'))
        return await new Promise<Response>((resolve) => {
          finishLogout = resolve;
        });
      return new Response(JSON.stringify({ accessToken: token }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  );
  showApp(true);
  await userEvent.click(await screen.findByRole('button', { name: 'Выйти' }));
  await waitFor(() => expect(finishLogout).toBeDefined());
  fireEvent(
    window,
    new StorageEvent('storage', {
      key: 'web-access-monitor:session-event',
      newValue: JSON.stringify({
        type: 'logout',
        sessionId: 'session-one',
        nonce: 'one',
      }),
    }),
  );
  expect(
    await screen.findByRole('heading', { name: 'Вход' }),
  ).toBeInTheDocument();
  await act(async () => {
    finishLogout(new Response(null, { status: 401 }));
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  await waitFor(() =>
    expect(
      screen.queryByText('Не удалось связаться с сервером'),
    ).not.toBeInTheDocument(),
  );
});

it('не завершает новую сессию запоздавшим событием прежнего выхода', async () => {
  vi.stubGlobal('BroadcastChannel', undefined);
  const token = (sid: string) => `x.${btoa(JSON.stringify({ sid }))}.x`;
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async (request: Request) =>
        new Response(
          JSON.stringify({
            accessToken: token(
              new URL(request.url).pathname.endsWith('/login')
                ? 'new-session'
                : 'old-session',
            ),
          }),
          { headers: { 'Content-Type': 'application/json' } },
        ),
    ),
  );
  showApp(true);
  await screen.findByRole('heading', { name: 'Нет доступных разделов' });
  const event = () =>
    new StorageEvent('storage', {
      key: 'web-access-monitor:session-event',
      newValue: JSON.stringify({
        type: 'logout',
        sessionId: 'old-session',
        nonce: 'one',
      }),
    });
  fireEvent(window, event());
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Имя пользователя'), 'admin');
  await user.type(screen.getByLabelText('Пароль'), 'secret');
  await user.click(screen.getByRole('button', { name: 'Войти' }));
  await screen.findByRole('heading', { name: 'Нет доступных разделов' });
  fireEvent(window, event());
  expect(
    screen.getByRole('heading', { name: 'Нет доступных разделов' }),
  ).toBeInTheDocument();
});

it('требует сменить временный пароль и возвращает на вход', async () => {
  window.history.replaceState({}, '', '/');
  const fetch = vi.fn(async (request: Request) => {
    const path = new URL(request.url).pathname;
    if (path === '/api/auth/login')
      return new Response(
        JSON.stringify({ accessToken: 'temporary', mustChangePassword: true }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    if (path === '/api/auth/change-password') {
      expect(request.headers.get('authorization')).toBe('Bearer temporary');
      const body = await request.json();
      if (body.password === 'Temp1234')
        return new Response(JSON.stringify({ code: 'PASSWORD_UNCHANGED' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      expect(body).toEqual({ password: 'newPass123' });
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 401 });
  });
  vi.stubGlobal('fetch', fetch);
  showApp(true);
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Имя пользователя'), 'employee');
  await user.type(screen.getByLabelText('Пароль'), 'Temp1234');
  await user.click(screen.getByRole('button', { name: 'Войти' }));
  expect(
    await screen.findByRole('heading', { name: 'Смена временного пароля' }),
  ).toBeInTheDocument();
  await user.type(screen.getByLabelText('Новый пароль'), 'short');
  await user.click(screen.getByRole('button', { name: 'Сменить пароль' }));
  expect(screen.getByRole('alert')).toHaveTextContent('от 8 до 72');
  await user.clear(screen.getByLabelText('Новый пароль'));
  await user.type(screen.getByLabelText('Новый пароль'), 'Temp1234');
  await user.click(screen.getByRole('button', { name: 'Сменить пароль' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'должен отличаться',
  );
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  await user.clear(screen.getByLabelText('Новый пароль'));
  await user.type(screen.getByLabelText('Новый пароль'), 'newPass123');
  await user.click(screen.getByRole('button', { name: 'Сменить пароль' }));
  expect(
    await screen.findByRole('heading', { name: 'Вход' }),
  ).toBeInTheDocument();
});

it('показывает страницу ошибки сети при смене временного пароля', async () => {
  window.history.replaceState({}, '', '/');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path === '/api/auth/refresh')
        return new Response(
          JSON.stringify({
            accessToken: 'temporary',
            mustChangePassword: true,
          }),
          { headers: { 'Content-Type': 'application/json' } },
        );
      throw new TypeError('network');
    }),
  );
  showApp(true);
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Новый пароль'), 'newPass123');
  await user.click(screen.getByRole('button', { name: 'Сменить пароль' }));
  expect(
    await screen.findByRole('button', { name: 'Повторить' }),
  ).toBeInTheDocument();
  expect(window.location.pathname).toBe('/server-error');
});
