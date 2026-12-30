import { useState } from 'react';
import { Button } from '@mantine/core';
import {
  useCreateDepartmentMutation,
  useDepartmentsQuery,
  useUpdateDepartmentMutation,
} from '../../api/departments-api';
import type { Department } from '../../types/department';
import { useDirectoryList } from '../../hooks/useDirectoryList';
import { TableActions } from '../../components/ui/TableActions/TableActions';
import { DirectoryTable } from '../../components/ui/DirectoryTable/DirectoryTable';
import { DirectoryNameForm } from '../../components/ui/DirectoryNameForm/DirectoryNameForm';
import { useTableLoadError } from '../../hooks/useTableLoadError';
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
      <DirectoryTable
        title="Подразделения"
        list={list}
        hasData={departments.data !== undefined}
        isLoading={departments.isLoading}
        isFetching={departments.isFetching}
        isError={departments.isError}
        headerAction={
          role === 'ADMIN' && (
            <Button onClick={() => setEditing(null)}>
              Добавить подразделение
            </Button>
          )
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
      />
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
          messages={{
            title: editing ? 'Изменить подразделение' : 'Новое подразделение',
            successMessage: editing
              ? 'Подразделение изменено'
              : 'Подразделение создано',
            conflictMessage:
              'Подразделение с таким названием уже существует',
            failureMessage: 'Не удалось сохранить подразделение',
          }}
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
