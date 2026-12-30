import type { ReactNode } from 'react';
import { Text, TextInput } from '@mantine/core';
import type { useDirectoryList } from '../../../hooks/useDirectoryList';
import { DataTable } from '../DataTable/DataTable';
import { TablePagination } from '../TablePagination/TablePagination';
import styles from './DirectoryTable.module.css';

/** Renders the shared name-search, name-sort, empty-state and pagination wiring for client-paginated directory tables. */
export function DirectoryTable<T extends { id: number; name: string }>({
  title,
  list,
  hasData,
  isLoading,
  isFetching,
  isError,
  headerAction,
  actions,
}: {
  title: string;
  list: ReturnType<typeof useDirectoryList<T>>;
  hasData: boolean;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  headerAction?: ReactNode;
  actions?: (item: T) => ReactNode;
}) {
  return (
    <div className={styles.table}>
      <DataTable
        title={title}
        visibleRows={list.pageSize}
        columns={[
          {
            key: 'name',
            title: 'Название',
            render: (item: T) => item.name,
            onSort: list.toggleSort,
            sortDirection: list.sort,
          },
        ]}
        scrollResetKey={`${list.currentPage}:${list.pageSize}`}
        showEmptyState={hasData && !isFetching && !isError}
        records={list.records}
        recordKey={(item) => item.id}
        headerAction={headerAction}
        tools={
          <>
            <TextInput
              label="Поиск"
              value={list.search}
              onChange={(event) => list.setSearch(event.currentTarget.value)}
            />
            {isLoading && <Text>Загрузка…</Text>}
          </>
        }
        actions={actions}
        footer={
          <TablePagination
            total={list.total}
            pages={list.pages}
            page={list.currentPage}
            onChange={list.setPage}
            pageSize={list.pageSize}
            onPageSizeChange={list.setPageSize}
          />
        }
      />
    </div>
  );
}
