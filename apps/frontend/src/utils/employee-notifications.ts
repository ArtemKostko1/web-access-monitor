import { notifications } from '@mantine/notifications';

export const EMPLOYEE_UNAVAILABLE_MESSAGE =
  'Сотрудник больше недоступен или уже удалён';

export function showEmployeeUnavailableNotification(): void {
  notifications.show({
    message: EMPLOYEE_UNAVAILABLE_MESSAGE,
    color: 'yellow',
  });
}
