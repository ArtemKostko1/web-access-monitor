import { localStorageColorSchemeManager } from '@mantine/core';
import { COLOR_SCHEME_STORAGE_KEY } from './color-scheme-storage-key';

export { COLOR_SCHEME_STORAGE_KEY };

const baseManager = localStorageColorSchemeManager({
  key: COLOR_SCHEME_STORAGE_KEY,
});

function isSupportedScheme(value: unknown): value is 'light' | 'dark' {
  return value === 'light' || value === 'dark';
}

/** Built-in Mantine localStorage manager restricted to light and dark schemes. */
export const colorSchemeManager: ReturnType<
  typeof localStorageColorSchemeManager
> = {
  get: (defaultValue) => {
    const stored = baseManager.get(defaultValue);
    return isSupportedScheme(stored) ? stored : defaultValue;
  },
  set: (value) => {
    if (isSupportedScheme(value)) baseManager.set(value);
  },
  subscribe: (onUpdate) =>
    baseManager.subscribe((value) => {
      if (isSupportedScheme(value)) onUpdate(value);
    }),
  unsubscribe: () => baseManager.unsubscribe(),
  clear: () => baseManager.clear(),
};
