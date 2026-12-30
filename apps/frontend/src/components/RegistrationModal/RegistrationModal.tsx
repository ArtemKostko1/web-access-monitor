import { useState } from 'react';
import {
  Button,
  Group,
  Modal,
  Select,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { useCreateEmployeeMutation } from '../../api/employees-api';
import type { Role } from '../../types/role';
import { useDepartmentsQuery } from '../../api/departments-api';
import { useRolesQuery } from '../../api/roles-api';
import { useConfirmDiscard } from '../../hooks/useConfirmDiscard';
import { DiscardChangesModal } from '../ui/DiscardChangesModal/DiscardChangesModal';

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
  const [create, { isLoading }] = useCreateEmployeeMutation();
  const isDirty =
    fullName.trim() !== '' ||
    username !== '' ||
    departmentId !== null ||
    role !== null;
  const { confirmDiscard, requestClose, stay, discard } = useConfirmDiscard(
    isDirty,
    isLoading,
    onClose,
  );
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
      if (
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        error.status === 409
      )
        setErrors({ username: 'Этот логин уже занят' });
      else if (
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        error.status === 400 &&
        'data' in error &&
        typeof error.data === 'object' &&
        error.data !== null &&
        'message' in error.data &&
        error.data.message === 'Подразделение не найдено'
      )
        setErrors({ departmentId: 'Подразделение не найдено' });
      else if (
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        error.status === 400 &&
        'data' in error &&
        typeof error.data === 'object' &&
        error.data !== null &&
        'message' in error.data &&
        (typeof error.data.message === 'string' ||
          (Array.isArray(error.data.message) &&
            error.data.message.every(
              (item: unknown) => typeof item === 'string',
            )))
      )
        setServerError(
          Array.isArray(error.data.message)
            ? error.data.message.join('. ')
            : error.data.message,
        );
      else
        setServerError(
          'Не удалось создать сотрудника. Проверьте данные и попробуйте снова',
        );
    }
  };
  return (
    <Modal.Stack>
      <Modal
        stackId="registration-form"
        centered
        opened
        onClose={requestClose}
        title="Новый сотрудник"
        closeOnClickOutside={!isLoading}
        closeOnEscape={!isLoading}
        withCloseButton={!isLoading}
        closeButtonProps={{ 'aria-label': 'Закрыть' }}
      >
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Stack>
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
              <Button
                variant="subtle"
                onClick={() => void departments.refetch()}
              >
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
            <Group justify="flex-end">
              <Button
                variant="default"
                onClick={requestClose}
                disabled={isLoading}
              >
                Отмена
              </Button>
              <Button type="submit" loading={isLoading}>
                Создать
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
      <DiscardChangesModal
        stackId="registration-discard"
        opened={confirmDiscard}
        onStay={stay}
        onDiscard={discard}
      />
    </Modal.Stack>
  );
}
