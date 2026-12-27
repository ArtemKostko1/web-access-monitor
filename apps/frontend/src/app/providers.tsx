import { MantineProvider } from '@mantine/core';
import { Provider } from 'react-redux';
import type { ReactNode } from 'react';
import { theme } from '../config/theme';
import { store } from '../store/store';

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <Provider store={store}>
      <MantineProvider theme={theme}>{children}</MantineProvider>
    </Provider>
  );
}
