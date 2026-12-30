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

it('selects a clicked row and moves selection to another row', async () => {
  render(
    <DataTable
      title="Список"
      columns={[
        {
          key: 'name',
          title: 'Имя',
          render: (row: { id: number; name: string }) => row.name,
        },
        { key: 'id', title: 'Номер', render: (row) => row.id },
      ]}
      records={[
        { id: 1, name: 'Иван' },
        { id: 2, name: 'Анна' },
      ]}
      recordKey={(row) => row.id}
    />,
  );
  const user = userEvent.setup();
  const first = screen.getByText('Иван').closest('tr');
  const second = screen.getByText('Анна').closest('tr');
  await user.click(screen.getByText('Иван'));
  expect(first).toHaveAttribute('aria-selected', 'true');
  expect(second).toHaveAttribute('aria-selected', 'false');
  await user.click(screen.getByText('Анна'));
  expect(first).toHaveAttribute('aria-selected', 'false');
  expect(second).toHaveAttribute('aria-selected', 'true');
  await user.click(screen.getByText('Анна'));
  expect(second).toHaveAttribute('aria-selected', 'false');
});

it('clears row selection when Escape is pressed', async () => {
  render(
    <DataTable
      title="Список"
      columns={[
        {
          key: 'name',
          title: 'Имя',
          render: (row: { id: number; name: string }) => row.name,
        },
      ]}
      records={[{ id: 1, name: 'Иван' }]}
      recordKey={(row) => row.id}
    />,
  );
  const user = userEvent.setup();
  const row = screen.getByText('Иван').closest('tr');
  await user.click(screen.getByText('Иван'));
  expect(row).toHaveAttribute('aria-selected', 'true');
  await user.keyboard('{Escape}');
  expect(row).toHaveAttribute('aria-selected', 'false');
});

it('passes visibleRows to the scroll container as a CSS custom property', () => {
  render(
    <DataTable
      title="Список"
      visibleRows={25}
      columns={[
        {
          key: 'name',
          title: 'Имя',
          render: (row: { id: number; name: string }) => row.name,
        },
      ]}
      records={[{ id: 1, name: 'Иван' }]}
      recordKey={(row) => row.id}
    />,
  );
  expect(screen.getByRole('table').parentElement).toHaveStyle(
    '--visible-rows: 25',
  );
});

it('keeps row selection when Escape closes an open dialog', async () => {
  render(
    <>
      <DataTable
        title="Список"
        columns={[
          {
            key: 'name',
            title: 'Имя',
            render: (row: { id: number; name: string }) => row.name,
          },
        ]}
        records={[{ id: 1, name: 'Иван' }]}
        recordKey={(row) => row.id}
      />
      <div role="dialog" />
    </>,
  );
  const user = userEvent.setup();
  const row = screen.getByText('Иван').closest('tr');
  await user.click(screen.getByText('Иван'));
  await user.keyboard('{Escape}');
  expect(row).toHaveAttribute('aria-selected', 'true');
});
