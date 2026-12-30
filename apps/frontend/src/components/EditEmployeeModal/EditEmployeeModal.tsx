import { useState } from 'react';
import { Text, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useUpdateEmployeeMutation } from '../../api/employees-api';
import { getApiErrorDetail, getApiErrorStatus } from '../../api/api-error';
import { DirectoryModalForm } from '../ui/DirectoryModalForm/DirectoryModalForm';
import { EmployeeDepartmentRoleFields } from '../EmployeeDepartmentRoleFields/EmployeeDepartmentRoleFields';
import { showEmployeeUnavailableNotification } from '../../utils/employee-notifications';
import type { Employee } from '../../types/employee';
import type { Role } from '../../types/role';

const genericFailureMessage =
  'Не удалось изменить сотрудника. Проверьте данные и попробуйте снова';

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
    else if (trimmedName.length > 150)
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
        showEmployeeUnavailableNotification();
        return;
      }
      const message = getApiErrorDetail(error);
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
      <EmployeeDepartmentRoleFields
        accessToken={accessToken}
        departmentId={departmentId}
        role={role}
        departmentError={errors.departmentId}
        roleError={errors.role}
        onDepartmentChange={(value) => {
          setDepartmentId(value);
          setErrors((current) => ({ ...current, departmentId: '' }));
        }}
        onRoleChange={setRole}
      />
      {serverError && (
        <Text role="alert" c="red">
          {serverError}
        </Text>
      )}
    </DirectoryModalForm>
  );
}
