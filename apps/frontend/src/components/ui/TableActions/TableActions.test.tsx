// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { TableActions } from './TableActions';

it('renders available actions and invokes their handlers', async () => {
  const edit = vi.fn();
  const remove = vi.fn();
  render(
    <MantineProvider>
      <TableActions onEdit={edit} onDelete={remove} />
    </MantineProvider>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Изменить' }));
  await userEvent.click(screen.getByRole('button', { name: 'Удалить' }));
  expect(edit).toHaveBeenCalledOnce();
  expect(remove).toHaveBeenCalledOnce();
});
