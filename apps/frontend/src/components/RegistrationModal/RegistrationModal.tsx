import { useState } from 'react';
import { Button, Select, Text, TextInput } from '@mantine/core';
import { useCreateEmployeeMutation } from '../../api/employees-api';
import type { Role } from '../../types/role';
import { useDepartmentsQuery } from '../../api/departments-api';
import { useRolesQuery } from '../../api/roles-api';
import { getApiErrorMessageText, getApiErrorStatus } from '../../api/api-error';
import { DirectoryModalForm } from '../ui/DirectoryModalForm/DirectoryModalForm';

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
  const departments = useDepartmentsQuery(accessToken);
  const roles = useRolesQuery(accessToken);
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
      const message = getApiErrorMessageText(error);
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
      noValidate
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
      <Select
        label="Подразделение"
        searchable
        data={(departments.data ?? []).map((x) => ({
          value: String(x.id),
          label: x.name,
        }))}
        value={departmentId}
        onChange={setDepartmentId}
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
        data={(roles.data ?? []).map((x) => ({
          value: x.code,
          label: x.title,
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
