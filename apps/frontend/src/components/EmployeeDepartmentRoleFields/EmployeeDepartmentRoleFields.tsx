import { Button, Select } from '@mantine/core';
import { useDepartmentsQuery } from '../../api/departments-api';
import { useRolesQuery } from '../../api/roles-api';
import type { Role } from '../../types/role';

/** Renders department and role selects backed by reference queries, showing load errors with retry buttons. */
export function EmployeeDepartmentRoleFields({
  accessToken,
  departmentId,
  role,
  departmentError,
  roleError,
  onDepartmentChange,
  onRoleChange,
}: {
  accessToken: string;
  departmentId: string | null;
  role: Role | null;
  departmentError?: string;
  roleError?: string;
  onDepartmentChange: (value: string | null) => void;
  onRoleChange: (value: Role | null) => void;
}) {
  const departments = useDepartmentsQuery(accessToken);
  const roles = useRolesQuery(accessToken);

  return (
    <>
      <Select
        label="Подразделение"
        searchable
        data={(departments.data ?? []).map((item) => ({
          value: String(item.id),
          label: item.name,
        }))}
        value={departmentId}
        onChange={onDepartmentChange}
        disabled={departments.isLoading || departments.isError}
        error={
          departments.isError
            ? 'Не удалось загрузить подразделения'
            : departmentError
        }
      />
      {departments.isError && (
        <Button variant="subtle" onClick={() => void departments.refetch()}>
          Повторить загрузку подразделений
        </Button>
      )}
      <Select
        label="Роль"
        data={(roles.data ?? []).map((item) => ({
          value: item.code,
          label: item.title,
        }))}
        value={role}
        onChange={(value) => onRoleChange(value as Role | null)}
        disabled={roles.isLoading || roles.isError}
        error={roles.isError ? 'Не удалось загрузить роли' : roleError}
      />
      {roles.isError && (
        <Button variant="subtle" onClick={() => void roles.refetch()}>
          Повторить загрузку ролей
        </Button>
      )}
    </>
  );
}
