import { useState } from 'react';
import { notifications } from '@mantine/notifications';
import { baseApi } from '../../api/base-api';
import { useDeleteEmployeeMutation } from '../../api/employees-api';
import { getApiErrorDetail, getApiErrorStatus } from '../../api/api-error';
import { useAppDispatch } from '../../store/hooks';
import type { Employee } from '../../types/employee';
import { EmployeeConfirmModal } from '../EmployeeConfirmModal/EmployeeConfirmModal';
import { showEmployeeUnavailableNotification } from '../../utils/employee-notifications';

const genericErrorMessage =
  'Не удалось удалить сотрудника. Попробуйте повторить ещё раз';

/** Confirms employee soft deletion, keeping the dialog open with 409 or network errors; refreshes the Employees list on success (via RTK Query tag invalidation) and on 404. */
export function DeleteEmployeeModal({
  employee,
  accessToken,
  onClose,
}: {
  employee: Employee;
  accessToken: string;
  onClose: () => void;
}) {
  const [serverError, setServerError] = useState('');
  const dispatch = useAppDispatch();
  const [remove, { isLoading: loading }] = useDeleteEmployeeMutation();

  const confirm = async () => {
    if (loading) return;
    setServerError('');
    try {
      await remove({ id: employee.id, accessToken }).unwrap();
      notifications.show({ message: 'Сотрудник удалён', color: 'green' });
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
    }
  };

  return (
    <EmployeeConfirmModal
      stackId="employee-delete-confirmation"
      title="Удаление сотрудника"
      employeeLabel={`${employee.fullName} (логин: ${employee.username})`}
      description="Сотрудник будет исключён из списка действующих, его доступ к системе прекратится, а исторические и аналитические данные сохранятся."
      confirmLabel="Удалить"
      confirmColor="red"
      loading={loading}
      serverError={serverError}
      onConfirm={() => void confirm()}
      onClose={onClose}
    />
  );
}
