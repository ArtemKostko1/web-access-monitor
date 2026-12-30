// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { MantineProvider } from '@mantine/core';
import { configureStore } from '@reduxjs/toolkit';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../../src/app/App';
import { baseApi } from '../../src/api/base-api';
import { colorSchemeManager } from '../../src/config/color-scheme-manager';
import { theme } from '../../src/config/theme';

const STORAGE_KEY = 'mantine-color-scheme-value';

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-mantine-color-scheme');
  window.history.replaceState(null, '', '/');
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    }),
  });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubAuthenticatedFetch(role = 'EMPLOYEE', mustChangePassword = false) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith('/refresh'))
        return new Response(
          JSON.stringify({ accessToken: 'token', mustChangePassword }),
          { headers: { 'Content-Type': 'application/json' } },
        );
      if (path.endsWith('/auth/me'))
        return new Response(JSON.stringify({ role }), {
          headers: { 'Content-Type': 'application/json' },
        });
      return new Response(null, { status: 401 });
    }),
  );
}

function showApp() {
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MantineProvider
        theme={theme}
        defaultColorScheme="light"
        colorSchemeManager={colorSchemeManager}
      >
        <App />
      </MantineProvider>
    </Provider>,
  );
}

it('переключает светлую и тёмную тему в шапке, сохраняет выбор и восстанавливает его после повторного монтирования', async () => {
  stubAuthenticatedFetch();
  showApp();
  await screen.findByRole('heading', { name: 'Нет доступных разделов' });

  const toggle = screen.getByRole('button', {
    name: 'Включить тёмную тему',
  });
  expect(document.documentElement).toHaveAttribute(
    'data-mantine-color-scheme',
    'light',
  );
  const logout = screen.getByRole('button', { name: 'Выйти' });
  expect(
    toggle.compareDocumentPosition(logout) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();

  const user = userEvent.setup();
  await user.click(toggle);

  expect(document.documentElement).toHaveAttribute(
    'data-mantine-color-scheme',
    'dark',
  );
  expect(window.localStorage.getItem(STORAGE_KEY)).toBe('dark');
  await screen.findByRole('button', { name: 'Включить светлую тему' });

  cleanup();
  showApp();
  await screen.findByRole('heading', { name: 'Нет доступных разделов' });
  expect(document.documentElement).toHaveAttribute(
    'data-mantine-color-scheme',
    'dark',
  );
  await user.click(
    await screen.findByRole('button', { name: 'Включить светлую тему' }),
  );
  expect(document.documentElement).toHaveAttribute(
    'data-mantine-color-scheme',
    'light',
  );
  expect(window.localStorage.getItem(STORAGE_KEY)).toBe('light');
  await screen.findByRole('button', { name: 'Включить тёмную тему' });
});

it.each([
  ['dark', 'dark', 'Включить светлую тему'],
  ['light', 'light', 'Включить тёмную тему'],
  ['blue', 'light', 'Включить тёмную тему'],
  ['auto', 'light', 'Включить тёмную тему'],
] as const)(
  'при сохранённом значении %s применяет схему %s',
  async (stored, expectedScheme, expectedLabel) => {
    window.localStorage.setItem(STORAGE_KEY, stored);
    stubAuthenticatedFetch();
    showApp();
    await screen.findByRole('heading', { name: 'Нет доступных разделов' });
    expect(document.documentElement).toHaveAttribute(
      'data-mantine-color-scheme',
      expectedScheme,
    );
    expect(
      await screen.findByRole('button', { name: expectedLabel }),
    ).toBeInTheDocument();
  },
);

it('не переключается в тёмную схему ОС при сохранённом значении auto', async () => {
  window.localStorage.setItem(STORAGE_KEY, 'auto');
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: query === '(prefers-color-scheme: dark)',
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    }),
  });
  stubAuthenticatedFetch();
  showApp();
  await screen.findByRole('heading', { name: 'Нет доступных разделов' });
  expect(document.documentElement).toHaveAttribute(
    'data-mantine-color-scheme',
    'light',
  );
  expect(
    screen.getByRole('button', { name: 'Включить тёмную тему' }),
  ).toBeInTheDocument();
});

it('при отсутствии сохранённого значения остаётся в светлой теме', async () => {
  stubAuthenticatedFetch();
  showApp();
  await screen.findByRole('heading', { name: 'Нет доступных разделов' });
  expect(document.documentElement).toHaveAttribute(
    'data-mantine-color-scheme',
    'light',
  );
  expect(
    screen.getByRole('button', { name: 'Включить тёмную тему' }),
  ).toBeInTheDocument();
});

it('показывает переключатель на странице обязательной смены пароля без навигации', async () => {
  stubAuthenticatedFetch('EMPLOYEE', true);
  showApp();
  await screen.findByRole('heading', { name: 'Смена временного пароля' });
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Включить тёмную тему' }),
  ).toBeInTheDocument();
});

it('синхронизирует смену темы из другой вкладки через событие storage', async () => {
  stubAuthenticatedFetch();
  showApp();
  await screen.findByRole('heading', { name: 'Нет доступных разделов' });
  window.localStorage.setItem(STORAGE_KEY, 'dark');
  fireEvent(
    window,
    new StorageEvent('storage', {
      key: STORAGE_KEY,
      newValue: 'dark',
      storageArea: window.localStorage,
    }),
  );
  await screen.findByRole('button', { name: 'Включить светлую тему' });
  expect(document.documentElement).toHaveAttribute(
    'data-mantine-color-scheme',
    'dark',
  );

  fireEvent(
    window,
    new StorageEvent('storage', {
      key: STORAGE_KEY,
      newValue: 'auto',
      storageArea: window.localStorage,
    }),
  );
  expect(document.documentElement).toHaveAttribute(
    'data-mantine-color-scheme',
    'dark',
  );
});

it('на странице входа применяет сохранённую тёмную тему без кнопки переключения', async () => {
  window.history.replaceState(null, '', '/login');
  window.localStorage.setItem(STORAGE_KEY, 'dark');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 401 })),
  );
  showApp();
  await screen.findByRole('heading', { name: 'Вход' });
  expect(document.documentElement).toHaveAttribute(
    'data-mantine-color-scheme',
    'dark',
  );
  expect(
    screen.queryByRole('button', { name: /Включить (тёмную|светлую) тему/ }),
  ).not.toBeInTheDocument();
});

it('на странице потери связи с сервером применяет сохранённую тёмную тему без кнопки переключения', async () => {
  window.localStorage.setItem(STORAGE_KEY, 'dark');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new TypeError('network');
    }),
  );
  showApp();
  await screen.findByText('Не удалось связаться с сервером');
  await vi.waitFor(() =>
    expect(window.location.pathname).toBe('/server-error'),
  );
  expect(document.documentElement).toHaveAttribute(
    'data-mantine-color-scheme',
    'dark',
  );
  expect(
    screen.queryByRole('button', { name: /Включить (тёмную|светлую) тему/ }),
  ).not.toBeInTheDocument();
});
