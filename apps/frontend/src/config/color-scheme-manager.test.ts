// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from 'vitest';
import {
  COLOR_SCHEME_STORAGE_KEY,
  colorSchemeManager,
} from './color-scheme-manager';

beforeEach(() => window.localStorage.clear());
afterEach(() => window.localStorage.clear());

it('stores supported schemes under the Mantine storage key', () => {
  colorSchemeManager.set('dark');
  expect(window.localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBe('dark');
  expect(colorSchemeManager.get('light')).toBe('dark');

  colorSchemeManager.set('light');
  expect(window.localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBe('light');
});

it('ignores unsupported schemes in set instead of persisting them', () => {
  colorSchemeManager.set('dark');
  colorSchemeManager.set('auto');
  expect(window.localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBe('dark');

  window.localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
  colorSchemeManager.set('auto');
  expect(window.localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBeNull();
  expect(colorSchemeManager.get('light')).toBe('light');
});
