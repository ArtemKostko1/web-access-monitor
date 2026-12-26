// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { MantineProvider } from '@mantine/core';
import { configureStore } from '@reduxjs/toolkit';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../../App';
import { baseApi } from '../../store/api/base-api';

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }),
});
function showApp() {
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider>
        <App />
      </MantineProvider>
    </Provider>,
  );
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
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
    await screen.findByRole('heading', { name: 'Главная' }),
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
    await screen.findByRole('heading', { name: 'Главная' }),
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
  expect(main).toHaveStyle({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  });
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
