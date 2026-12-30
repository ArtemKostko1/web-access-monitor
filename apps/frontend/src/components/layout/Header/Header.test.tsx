// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { MantineProvider } from '@mantine/core';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { Header } from './Header';

afterEach(cleanup);

it('отображает кнопку выхода с иконкой без текста и показывает tooltip', async () => {
  const user = userEvent.setup();
  render(
    <MantineProvider>
      <Header
        onToggle={vi.fn()}
        onLogout={vi.fn()}
        loggingOut={false}
        showNavigation={false}
      />
    </MantineProvider>,
  );

  const logout = screen.getByRole('button', { name: 'Выйти' });
  expect(logout.textContent).toBe('');
  expect(logout.querySelector('svg')).not.toBeNull();

  await user.hover(logout);
  const tooltip = await screen.findByRole('tooltip', { hidden: true });
  expect(tooltip).toHaveTextContent('Выйти');
  expect(logout).toHaveAttribute('aria-describedby', tooltip.id);
});
