import { useState } from 'react';
import {
  Button,
  Checkbox,
  Group,
  Modal,
  NativeSelect,
  Stack,
  Text,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  useDeleteDepartmentMutation,
  useDepartmentEmployeesQuery,
  useTransferDepartmentEmployeesMutation,
  type Department,
} from '../../api/departments-api';

/** Transfers selected employees immediately and allows deletion after the department is empty. */
export function DeleteDepartmentModal({
  department,
  departments,
  accessToken,
  onClose,
  refreshDepartments,
}: {
  department: Department;
  departments: Department[];
  accessToken: string;
  onClose: () => void;
  refreshDepartments: () => Promise<Department[] | undefined>;
}) {
  const employees = useDepartmentEmployeesQuery(
    { id: department.id, accessToken },
    { refetchOnMountOrArgChange: true },
  );
  const [remove, deleting] = useDeleteDepartmentMutation();
  const [transfer, transferring] = useTransferDepartmentEmployeesMutation();
  const [selected, setSelected] = useState<number[]>([]);
  const [destination, setDestination] = useState<string | null>(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const remaining = employees.data ?? [];
  const loading = deleting.isLoading || transferring.isLoading || refreshing;
  const close = () => {
    if (!loading) onClose();
  };
  const refresh = async () => {
    setRefreshing(true);
    try {
      const [availableDepartments, result] = await Promise.all([
        refreshDepartments(),
        employees.refetch(),
      ]);
      if (!availableDepartments) {
        notifications.show({
          message: 'Не удалось обновить подразделения',
          color: 'red',
        });
        return;
      }
      if (!availableDepartments.some((item) => item.id === department.id)) {
        notifications.show({
          message: 'Подразделение больше недоступно',
          color: 'yellow',
        });
        onClose();
        return;
      }
      if (result.isError || !result.data) {
        notifications.show({
          message: 'Не удалось обновить список сотрудников',
          color: 'red',
        });
        return;
      }
      const ids = new Set(result.data.map((employee) => employee.id));
      setSelected((current) => current.filter((id) => ids.has(id)));
      setDestination((current) =>
        current &&
        availableDepartments.some((item) => String(item.id) === current)
          ? current
          : null,
      );
      setNeedsRefresh(false);
    } finally {
      setRefreshing(false);
    }
  };
  const move = async () => {
    if (!destination || !selected.length) return;
    try {
      await transfer({
        id: department.id,
        accessToken,
        employeeIds: selected,
        departmentId: Number(destination),
      }).unwrap();
      setSelected([]);
      setDestination(null);
      await employees.refetch();
      notifications.show({ message: 'Сотрудники переведены', color: 'green' });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        error.status === 409
      ) {
        await Promise.all([refreshDepartments(), employees.refetch()]);
        setSelected([]);
        notifications.show({
          message: 'Состав или целевое подразделение изменились',
          color: 'red',
        });
      } else if (
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        (error.status === 'FETCH_ERROR' || error.status === 'TIMEOUT_ERROR')
      ) {
        setNeedsRefresh(true);
        notifications.show({
          message:
            'Результат перевода неизвестен. Обновите список сотрудников.',
          color: 'red',
        });
      } else
        notifications.show({
          message: 'Не удалось перевести сотрудников',
          color: 'red',
        });
    }
  };
  const save = async () => {
    try {
      await remove({ id: department.id, accessToken, transfers: [] }).unwrap();
      notifications.show({ message: 'Подразделение удалено', color: 'green' });
      onClose();
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        error.status === 409
      ) {
        await Promise.all([refreshDepartments(), employees.refetch()]);
        setSelected([]);
        notifications.show({
          message:
            'Состав подразделения или целевые подразделения изменились. Проверьте распределение.',
          color: 'red',
        });
      } else if (
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        (error.status === 'FETCH_ERROR' || error.status === 'TIMEOUT_ERROR')
      ) {
        setNeedsRefresh(true);
        notifications.show({
          message:
            'Результат удаления неизвестен. Обновите список сотрудников.',
          color: 'red',
        });
      } else
        notifications.show({
          message: 'Не удалось удалить подразделение',
          color: 'red',
        });
    }
  };
  return (
    <Modal
      stackId="delete-department"
      opened
      onClose={close}
      title={`Удаление: ${department.name}`}
      centered
      closeButtonProps={{ 'aria-label': 'Закрыть' }}
      closeOnEscape={!loading}
      closeOnClickOutside={!loading}
      withCloseButton={!loading}
    >
      <Stack>
        {employees.isLoading && <Text>Загрузка…</Text>}
        {employees.isError && (
          <Text role="alert">Не удалось загрузить сотрудников</Text>
        )}
        {(needsRefresh || employees.isError) && (
          <Button
            variant="default"
            loading={refreshing}
            onClick={() => void refresh()}
          >
            Обновить список
          </Button>
        )}
        {remaining.length > 0 && (
          <>
            <Checkbox
              label="Выбрать всех"
              disabled={loading || employees.isFetching}
              checked={selected.length === remaining.length}
              onChange={(event) =>
                setSelected(
                  event.currentTarget.checked
                    ? remaining.map((employee) => employee.id)
                    : [],
                )
              }
            />
            {remaining.map((employee) => (
              <Checkbox
                key={employee.id}
                disabled={loading || employees.isFetching}
                label={`${employee.fullName} (${employee.username}) — ${employee.roleTitle}${employee.blocked ? ' — заблокирован' : ''}`}
                checked={selected.includes(employee.id)}
                onChange={(event) => {
                  const checked = event.currentTarget.checked;
                  setSelected((current) =>
                    checked
                      ? [...current, employee.id]
                      : current.filter((id) => id !== employee.id),
                  );
                }}
              />
            ))}
            <NativeSelect
              label="Целевое подразделение"
              disabled={loading || employees.isFetching}
              value={destination ?? ''}
              onChange={(event) =>
                setDestination(event.currentTarget.value || null)
              }
              data={[
                { value: '', label: 'Выберите подразделение' },
                ...departments
                  .filter((item) => item.id !== department.id)
                  .map((item) => ({
                    value: String(item.id),
                    label: item.name,
                  })),
              ]}
            />
            <Button
              disabled={
                !selected.length ||
                !destination ||
                needsRefresh ||
                employees.isError ||
                refreshing ||
                employees.isFetching ||
                deleting.isLoading
              }
              loading={transferring.isLoading}
              onClick={() => void move()}
            >
              Перевести
            </Button>
          </>
        )}
        <Group grow wrap="nowrap">
          <Button variant="default" onClick={close} disabled={loading}>
            Отмена
          </Button>
          <Button
            color="red"
            disabled={
              !employees.data ||
              employees.isError ||
              needsRefresh ||
              refreshing ||
              employees.isFetching ||
              transferring.isLoading ||
              remaining.length > 0
            }
            loading={deleting.isLoading}
            onClick={() => void save()}
          >
            Удалить подразделение
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
