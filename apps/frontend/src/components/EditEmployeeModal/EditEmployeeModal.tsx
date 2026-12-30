import { useState } from 'react';
import { Button, Select, Text, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useDepartmentsQuery } from '../../api/departments-api';
import { useRolesQuery } from '../../api/roles-api';
import { useUpdateEmployeeMutation } from '../../api/employees-api';
import { getApiErrorStatus } from '../../api/api-error';
import { DirectoryModalForm } from '../ui/DirectoryModalForm/DirectoryModalForm';
import type { Employee } from '../../types/employee';
import type { Role } from '../../types/role';

const genericFailureMessage =
  'Не удалось изменить сотрудника. Проверьте данные и попробуйте снова';

function readServerMessage(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('data' in error))
    return undefined;
  const { data } = error;
  if (typeof data !== 'object' || data === null || !('message' in data))
    return undefined;
  const { message } = data;
  if (typeof message === 'string') return message;
  if (
    Array.isArray(message) &&
    message.every((item): item is string => typeof item === 'string')
  )
    return message.join('. ');
  return undefined;
}

/** Edits an employee's full name, department and role; login is read-only and never sent. */
export function EditEmployeeModal({
  employee,
  accessToken,
  onClose,
  onUnavailable,
}: {
  employee: Employee;
  accessToken: string;
  onClose: () => void;
  onUnavailable: () => void;
}) {
  const [fullName, setFullName] = useState(employee.fullName);
  const [departmentId, setDepartmentId] = useState<string | null>(
    String(employee.departmentId),
  );
  const [role, setRole] = useState<Role | null>(employee.role);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const departments = useDepartmentsQuery(accessToken);
  const roles = useRolesQuery(accessToken);
  const [update] = useUpdateEmployeeMutation();

  const isDirty =
    fullName.trim() !== employee.fullName.trim() ||
    departmentId !== String(employee.departmentId) ||
    role !== employee.role;

  const submit = async () => {
    const next: Record<string, string> = {};
    const trimmedName = fullName.trim();
    if (!trimmedName) next.fullName = 'ФИО обязательно';
    else if (/[\r\n\u0085\u2028\u2029]/.test(fullName))
      next.fullName = 'ФИО должно быть одной строкой';
    else if (fullName.length > 150)
      next.fullName = 'ФИО не должно превышать 150 символов';
    if (!departmentId) next.departmentId = 'Обязательное поле';
    if (!role) next.role = 'Обязательное поле';
    setErrors(next);
    setServerError('');
    if (Object.keys(next).length || !departmentId || !role) return;

    try {
      await update({
        accessToken,
        id: employee.id,
        fullName: trimmedName,
        departmentId: Number(departmentId),
        role,
      }).unwrap();
      onClose();
      notifications.show({ message: 'Сотрудник изменён', color: 'green' });
    } catch (error) {
      const status = getApiErrorStatus(error);
      if (status === 404) {
        onUnavailable();
        notifications.show({
          message: 'Сотрудник больше недоступен или уже удалён',
          color: 'yellow',
        });
        return;
      }
      const message = readServerMessage(error);
      if (status === 400 && message === 'Подразделение не найдено') {
        setErrors({ departmentId: 'Подразделение не найдено' });
        return;
      }
      if (status === 400 || status === 409) {
        setServerError(message ?? genericFailureMessage);
        return;
      }
      setServerError(genericFailureMessage);
    }
  };

  return (
    <DirectoryModalForm
      title="Редактирование сотрудника"
      isDirty={isDirty}
      onClose={onClose}
      onSubmit={submit}
      stackId="edit-employee"
      discardStackId="edit-employee-discard"
    >
      <TextInput
        label="ФИО"
        value={fullName}
        onChange={(event) => {
          setFullName(event.currentTarget.value);
          setErrors((current) => ({ ...current, fullName: '' }));
        }}
        error={errors.fullName}
      />
      <TextInput label="Логин" value={employee.username} readOnly />
      <Select
        label="Подразделение"
        searchable
        data={(departments.data ?? []).map((item) => ({
          value: String(item.id),
          label: item.name,
        }))}
        value={departmentId}
        onChange={(value) => {
          setDepartmentId(value);
          setErrors((current) => ({ ...current, departmentId: '' }));
        }}
        disabled={departments.isLoading || departments.isError}
        error={
          departments.isError
            ? 'Не удалось загрузить подразделения'
            : errors.departmentId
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
        onChange={(value) => setRole(value as Role | null)}
        disabled={roles.isLoading || roles.isError}
        error={roles.isError ? 'Не удалось загрузить роли' : errors.role}
      />
      {roles.isError && (
        <Button variant="subtle" onClick={() => void roles.refetch()}>
          Повторить загрузку ролей
        </Button>
      )}
      {serverError && (
        <Text role="alert" c="red">
          {serverError}
        </Text>
      )}
    </DirectoryModalForm>
  );
}
