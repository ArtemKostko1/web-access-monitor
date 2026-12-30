// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { MantineProvider } from '@mantine/core';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { DiscardChangesModal } from './DiscardChangesModal';

afterEach(cleanup);

it('renders discard confirmation text and delegates stay and discard choices', async () => {
  const onStay = vi.fn();
  const onDiscard = vi.fn();
  render(
    <MantineProvider>
      <DiscardChangesModal
        opened
        onStay={onStay}
        onDiscard={onDiscard}
      />
    </MantineProvider>,
  );
  expect(
    screen.getByRole('dialog', { name: 'Несохранённые изменения' }),
  ).toBeInTheDocument();
  expect(
    screen.getByText('Выйти без сохранения изменений?'),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Остаться' }));
  expect(onStay).toHaveBeenCalledOnce();
  expect(onDiscard).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Выйти' }));
  expect(onDiscard).toHaveBeenCalledOnce();
});
