import { useState } from 'react';
import { notifications } from '@mantine/notifications';
import { baseApi } from '../../api/base-api';
import { useSetEmployeeBlockedMutation } from '../../api/employees-api';
import { getApiErrorDetail, getApiErrorStatus } from '../../api/api-error';
import { useAppDispatch } from '../../store/hooks';
import type { Employee } from '../../types/employee';
import { EmployeeConfirmModal } from '../EmployeeConfirmModal/EmployeeConfirmModal';
import { showEmployeeUnavailableNotification } from '../../utils/employee-notifications';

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
  const description = employee.blocked
    ? 'Доступ сотрудника к системе будет возобновлён.'
    : 'Доступ сотрудника к системе будет прекращён, а активные сессии завершены.';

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
        showEmployeeUnavailableNotification();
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
    <EmployeeConfirmModal
      stackId="employee-block-confirmation"
      title={title}
      employeeLabel={`${employee.fullName} (логин: ${employee.username})`}
      description={description}
      confirmLabel={confirmLabel}
      confirmColor={employee.blocked ? undefined : 'red'}
      loading={loading}
      serverError={serverError}
      onConfirm={() => void confirm()}
      onClose={onClose}
    />
  );
}
