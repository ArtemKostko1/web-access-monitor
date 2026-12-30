import { useState } from 'react';
import { Text, TextInput } from '@mantine/core';
import { useCreateEmployeeMutation } from '../../api/employees-api';
import type { Role } from '../../types/role';
import { getApiErrorDetail, getApiErrorStatus } from '../../api/api-error';
import { DirectoryModalForm } from '../ui/DirectoryModalForm/DirectoryModalForm';
import { EmployeeDepartmentRoleFields } from '../EmployeeDepartmentRoleFields/EmployeeDepartmentRoleFields';

/** Opens the registration form; onSuccess receives the username after the account is created. */
export function RegistrationModal({
  accessToken,
  onClose,
  onSuccess,
}: {
  accessToken: string;
  onClose: () => void;
  onSuccess: (username: string) => void;
}) {
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [create] = useCreateEmployeeMutation();
  const isDirty =
    fullName.trim() !== '' ||
    username !== '' ||
    departmentId !== null ||
    role !== null;
  const submit = async () => {
    const next: Record<string, string> = {};
    if (!fullName.trim()) next.fullName = 'Обязательное поле';
    if (!username.trim()) next.username = 'Обязательное поле';
    else if (!/^[a-zA-Z0-9._-]{3,64}$/.test(username))
      next.username =
        'От 3 до 64 латинских букв, цифр, точек, подчёркиваний или дефисов';
    if (!departmentId) next.departmentId = 'Обязательное поле';
    if (!role) next.role = 'Обязательное поле';
    setErrors(next);
    if (Object.keys(next).length || !departmentId || !role) return;
    setServerError('');
    try {
      await create({
        accessToken,
        fullName: fullName.trim(),
        username,
        departmentId: Number(departmentId),
        role,
      }).unwrap();
      onSuccess(username);
    } catch (error) {
      const status = getApiErrorStatus(error);
      const message = getApiErrorDetail(error);
      if (status === 409) setErrors({ username: 'Этот логин уже занят' });
      else if (status === 400 && message === 'Подразделение не найдено')
        setErrors({ departmentId: 'Подразделение не найдено' });
      else if (status === 400 && message) setServerError(message);
      else
        setServerError(
          'Не удалось создать сотрудника. Проверьте данные и попробуйте снова',
        );
    }
  };
  return (
    <DirectoryModalForm
      title="Новый сотрудник"
      isDirty={isDirty}
      onClose={onClose}
      onSubmit={submit}
      submitLabel="Создать"
      stackId="registration-form"
      discardStackId="registration-discard"
    >
      <TextInput
        label="ФИО"
        value={fullName}
        onChange={(e) => setFullName(e.currentTarget.value)}
        error={errors.fullName}
      />
      <TextInput
        label="Логин"
        value={username}
        onChange={(e) => setUsername(e.currentTarget.value)}
        error={errors.username}
      />
      <EmployeeDepartmentRoleFields
        accessToken={accessToken}
        departmentId={departmentId}
        role={role}
        departmentError={errors.departmentId}
        roleError={errors.role}
        onDepartmentChange={setDepartmentId}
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
