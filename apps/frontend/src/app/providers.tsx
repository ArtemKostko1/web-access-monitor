import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { Provider } from 'react-redux';
import type { ReactNode } from 'react';
import { colorSchemeManager } from '../config/color-scheme-manager';
import { theme } from '../config/theme';
import { store } from '../store/store';

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <Provider store={store}>
      <MantineProvider
        theme={theme}
        defaultColorScheme="light"
        colorSchemeManager={colorSchemeManager}
      >
        <Notifications />
        {children}
      </MantineProvider>
    </Provider>
  );
}
