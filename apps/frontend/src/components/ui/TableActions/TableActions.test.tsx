// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { MantineProvider } from '@mantine/core';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { TableActions } from './TableActions';

afterEach(() => cleanup());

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
  expect(
    screen.queryByRole('button', { name: 'Заблокировать' }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Разблокировать' }),
  ).not.toBeInTheDocument();
  const deleteButton = screen.getByRole('button', { name: 'Удалить' });
  expect(deleteButton).not.toHaveTextContent('×');
  expect(deleteButton.querySelector('svg')).not.toBeNull();
  expect(deleteButton.style.color).toContain('red');
});

it('renders delete trash icon in red in dark color scheme too', () => {
  render(
    <MantineProvider forceColorScheme="dark">
      <TableActions onDelete={vi.fn()} />
    </MantineProvider>,
  );
  const deleteButton = screen.getByRole('button', { name: 'Удалить' });
  expect(deleteButton.querySelector('svg')).not.toBeNull();
  expect(deleteButton.style.color).toContain('red');
});

it('renders block action between edit and delete with state label and disabled flag', async () => {
  const edit = vi.fn();
  const toggleBlock = vi.fn();
  const remove = vi.fn();
  const { rerender } = render(
    <MantineProvider>
      <TableActions
        onEdit={edit}
        onToggleBlock={toggleBlock}
        blocked={false}
        onDelete={remove}
      />
    </MantineProvider>,
  );
  const buttons = screen.getAllByRole('button');
  expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
    'Изменить',
    'Заблокировать',
    'Удалить',
  ]);
  const blockButton = screen.getByRole('button', { name: 'Заблокировать' });
  expect(blockButton).toHaveAttribute('title', 'Заблокировать');
  expect(blockButton).toBeEnabled();
  await userEvent.click(blockButton);
  expect(toggleBlock).toHaveBeenCalledOnce();

  rerender(
    <MantineProvider>
      <TableActions
        onEdit={edit}
        onToggleBlock={toggleBlock}
        blocked
        blockDisabled
        onDelete={remove}
      />
    </MantineProvider>,
  );
  const unblockButton = screen.getByRole('button', { name: 'Разблокировать' });
  expect(unblockButton).toHaveAttribute('title', 'Разблокировать');
  expect(unblockButton).toBeDisabled();
});
