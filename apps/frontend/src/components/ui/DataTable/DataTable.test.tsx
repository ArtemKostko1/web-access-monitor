// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { DataTable } from './DataTable';

afterEach(cleanup);
it('renders configured columns, tools, actions and footer and passes handlers', async () => {
  const sort = vi.fn();
  const action = vi.fn();
  render(
    <DataTable
      title="Список"
      columns={[
        {
          key: 'name',
          title: 'Имя',
          description: 'Имя записи',
          type: 'text',
          render: (row: { id: number; name: string }) => row.name,
          onSort: sort,
        },
      ]}
      records={[{ id: 1, name: 'Иван' }]}
      recordKey={(row) => row.id}
      tools={<span>Фильтры</span>}
      actions={(row) => <button onClick={() => action(row.id)}>Открыть</button>}
      footer={<span>Страница 1</span>}
    />,
  );
  expect(screen.getByText('Иван')).toBeInTheDocument();
  expect(screen.getByText('Фильтры')).toBeInTheDocument();
  expect(screen.getByText('Страница 1')).toBeInTheDocument();
  expect(screen.getByRole('columnheader', { name: 'Имя' })).toHaveAttribute(
    'title',
    'Имя записи',
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Имя' }));
  await user.click(screen.getByRole('button', { name: 'Открыть' }));
  expect(sort).toHaveBeenCalledOnce();
  expect(action).toHaveBeenCalledWith(1);
});
