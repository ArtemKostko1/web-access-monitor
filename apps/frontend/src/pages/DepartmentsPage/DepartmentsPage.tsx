import { useEffect, useState } from 'react';
import { ActionIcon, Button, Group, Text, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  useCreateDepartmentMutation,
  useDepartmentsQuery,
  useUpdateDepartmentMutation,
  type Department,
} from '../../api/departments-api';
import { useDirectoryList } from '../../hooks/useDirectoryList';
import { DataTable } from '../../components/ui/DataTable/DataTable';
import { DirectoryNameForm } from '../../components/ui/DirectoryNameForm/DirectoryNameForm';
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
  useEffect(() => {
    if (departments.isError) {
      notifications.show({
        message: 'Не удалось загрузить подразделения',
        color: 'red',
      });
    }
  }, [departments.isError]);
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
              {departments.isError && (
                <Text role="alert">Не удалось загрузить подразделения</Text>
              )}
            </>
          }
          actions={
            role === 'ADMIN'
              ? (item) => (
                  <Group gap={4} justify="center">
                    <ActionIcon
                      variant="subtle"
                      aria-label="Изменить"
                      title="Изменить"
                      onClick={() => setEditing(item)}
                    >
                      <svg
                        aria-hidden="true"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
                      </svg>
                    </ActionIcon>
                    <ActionIcon
                      aria-label="Удалить"
                      title="Удалить"
                      color="red"
                      variant="subtle"
                      onClick={() => setDeleting(item)}
                    >
                      ×
                    </ActionIcon>
                  </Group>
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
