import { useState } from 'react';
import { Button, Group, Modal, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { baseApi } from '../../api/base-api';
import { useSetEmployeeBlockedMutation } from '../../api/employees-api';
import { getApiErrorDetail, getApiErrorStatus } from '../../api/api-error';
import { useAppDispatch } from '../../store/hooks';
import type { Employee } from '../../types/employee';

const genericErrorMessage =
  'Не удалось изменить состояние учётной записи. Попробуйте повторить ещё раз';

/** Confirms employee blocking or unblocking, keeping the dialog open with server errors and handling 404 by refreshing the list. Reports request activity via `onPendingChange`. */
export function BlockEmployeeModal({
  employee,
  accessToken,
  onPendingChange,
  onClose,
}: {
  employee: Employee;
  accessToken: string;
  onPendingChange: (pending: boolean) => void;
  onClose: () => void;
}) {
  const [serverError, setServerError] = useState('');
  const dispatch = useAppDispatch();
  const [setBlocked, { isLoading: loading }] = useSetEmployeeBlockedMutation();
  const confirmLabel = employee.blocked ? 'Разблокировать' : 'Заблокировать';
  const title = employee.blocked
    ? 'Разблокировка сотрудника'
    : 'Блокировка сотрудника';

  const requestClose = () => {
    if (!loading) onClose();
  };

  const confirm = async () => {
    if (loading) return;
    setServerError('');
    onPendingChange(true);
    try {
      await setBlocked({
        id: employee.id,
        blocked: !employee.blocked,
        accessToken,
      }).unwrap();
      notifications.show({
        message: employee.blocked
          ? 'Учётная запись разблокирована'
          : 'Учётная запись заблокирована',
        color: 'green',
      });
      onClose();
    } catch (error) {
      const status = getApiErrorStatus(error);
      if (status === 404) {
        void dispatch(baseApi.util.invalidateTags(['Employees']));
        onClose();
        notifications.show({
          message: 'Сотрудник больше недоступен или уже удалён',
          color: 'yellow',
        });
        return;
      }
      if (status === 409) {
        setServerError(getApiErrorDetail(error) ?? genericErrorMessage);
        return;
      }
      setServerError(genericErrorMessage);
    } finally {
      onPendingChange(false);
    }
  };

  return (
    <Modal
      stackId="employee-block-confirmation"
      opened
      onClose={requestClose}
      title={title}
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
          {employee.blocked
            ? 'Доступ сотрудника к системе будет возобновлён.'
            : 'Доступ сотрудника к системе будет прекращён, а активные сессии завершены.'}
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
            color={employee.blocked ? undefined : 'red'}
            loading={loading}
            disabled={loading}
            onClick={() => void confirm()}
          >
            {confirmLabel}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
