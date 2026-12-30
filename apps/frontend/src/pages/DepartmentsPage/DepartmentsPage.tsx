import { useState } from 'react';
import { Button, Text, TextInput } from '@mantine/core';
import {
  useCreateDepartmentMutation,
  useDepartmentsQuery,
  useUpdateDepartmentMutation,
  type Department,
} from '../../api/departments-api';
import { useDirectoryList } from '../../hooks/useDirectoryList';
import { TableActions } from '../../components/ui/DataTable/TableActions';
import { DataTable } from '../../components/ui/DataTable/DataTable';
import { DirectoryNameForm } from '../../components/ui/DirectoryNameForm/DirectoryNameForm';
import { useTableLoadError } from '../../hooks/useTableLoadError';
import { TablePagination } from '../../components/ui/TablePagination/TablePagination';
import styles from './DepartmentsPage.module.css';
import { DeleteDepartmentModal } from './DeleteDepartmentModal';

/** Displays the department directory; administrators can create, rename and delete entries. */
export function DepartmentsPage({
  accessToken,
  role,
}: {
  accessToken: string;
  role?: string;
}) {
  const departments = useDepartmentsQuery(accessToken);
  useTableLoadError(departments.isError, 'Не удалось загрузить подразделения');
  const [create] = useCreateDepartmentMutation();
  const [update] = useUpdateDepartmentMutation();
  const [deleting, setDeleting] = useState<Department | null>(null);
  const [editing, setEditing] = useState<Department | null | undefined>(
    undefined,
  );
  const list = useDirectoryList(departments.data ?? []);
  return (
    <>
      <div className={styles.table}>
        <DataTable
          title="Подразделения"
          columns={[
            {
              key: 'name',
              title: 'Название',
              render: (item: Department) => item.name,
              onSort: list.toggleSort,
              sortDirection: list.sort,
            },
          ]}
          scrollResetKey={`${list.currentPage}:${list.pageSize}`}
          showEmptyState={
            departments.data !== undefined &&
            !departments.isFetching &&
            !departments.isError
          }
          records={list.records}
          recordKey={(item) => item.id}
          headerAction={
            role === 'ADMIN' && (
              <Button onClick={() => setEditing(null)}>
                Добавить подразделение
              </Button>
            )
          }
          tools={
            <>
              <TextInput
                label="Поиск"
                value={list.search}
                onChange={(e) => {
                  list.setSearch(e.currentTarget.value);
                }}
              />
              {departments.isLoading && <Text>Загрузка…</Text>}
            </>
          }
          actions={
            role === 'ADMIN'
              ? (item) => (
                  <TableActions
                    onEdit={() => setEditing(item)}
                    onDelete={() => setDeleting(item)}
                  />
                )
              : undefined
          }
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
      {deleting && (
        <DeleteDepartmentModal
          department={deleting}
          departments={departments.data ?? []}
          accessToken={accessToken}
          refreshDepartments={async () => {
            const result = await departments.refetch();
            return result.isError ? undefined : result.data;
          }}
          onClose={() => setDeleting(null)}
        />
      )}
      {editing !== undefined && (
        <DirectoryNameForm
          initialName={editing?.name ?? ''}
          title={editing ? 'Изменить подразделение' : 'Новое подразделение'}
          successMessage={
            editing ? 'Подразделение изменено' : 'Подразделение создано'
          }
          conflictMessage={'Подразделение с таким названием уже существует'}
          failureMessage={'Не удалось сохранить подразделение'}
          save={(name) =>
            editing
              ? update({ accessToken, id: editing.id, name }).unwrap()
              : create({ accessToken, name }).unwrap()
          }
          onClose={() => setEditing(undefined)}
        />
      )}
    </>
  );
}
