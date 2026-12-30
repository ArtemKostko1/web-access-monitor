import { useState } from 'react';
import { Button, Group, Modal, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { baseApi } from '../../api/base-api';
import { useDeleteEmployeeMutation } from '../../api/employees-api';
import { getApiErrorDetail, getApiErrorStatus } from '../../api/api-error';
import { useAppDispatch } from '../../store/hooks';
import type { Employee } from '../../types/employee';

const genericErrorMessage =
  'Не удалось удалить сотрудника. Попробуйте повторить ещё раз';

/** Confirms employee soft deletion, keeping the dialog open with 409 or network errors and refreshing the list on 404. */
export function DeleteEmployeeModal({
  employee,
  accessToken,
  onClose,
  onListChanged,
}: {
  employee: Employee;
  accessToken: string;
  onClose: () => void;
  onListChanged: () => Promise<unknown>;
}) {
  const [serverError, setServerError] = useState('');
  const dispatch = useAppDispatch();
  const [remove, { isLoading: loading }] = useDeleteEmployeeMutation();

  const requestClose = () => {
    if (!loading) onClose();
  };

  const confirm = async () => {
    if (loading) return;
    setServerError('');
    try {
      await remove({ id: employee.id, accessToken }).unwrap();
      notifications.show({ message: 'Сотрудник удалён', color: 'green' });
      onClose();
      void onListChanged();
    } catch (error) {
      const status = getApiErrorStatus(error);
      if (status === 404) {
        void dispatch(baseApi.util.invalidateTags(['Employees']));
        onClose();
        notifications.show({
          message: 'Сотрудник больше недоступен или уже удалён',
          color: 'yellow',
        });
        void onListChanged();
        return;
      }
      if (status === 409) {
        setServerError(getApiErrorDetail(error) ?? genericErrorMessage);
        return;
      }
      setServerError(genericErrorMessage);
    }
  };

  return (
    <Modal
      stackId="employee-delete-confirmation"
      opened
      onClose={requestClose}
      title="Удаление сотрудника"
      centered
      closeOnEscape={!loading}
      closeOnClickOutside={!loading}
      withCloseButton={!loading}
      closeButtonProps={{ 'aria-label': 'Закрыть' }}
    >
      <Stack>
        <Text>
          {employee.fullName} (логин: {employee.username})
        </Text>
        <Text>
          Сотрудник будет исключён из списка действующих, его доступ к системе
          прекратится, а исторические и аналитические данные сохранятся.
        </Text>
        {serverError && (
          <Text role="alert" c="red">
            {serverError}
          </Text>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={requestClose} disabled={loading}>
            Отмена
          </Button>
          <Button
            color="red"
            loading={loading}
            disabled={loading}
            onClick={() => void confirm()}
          >
            Удалить
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
