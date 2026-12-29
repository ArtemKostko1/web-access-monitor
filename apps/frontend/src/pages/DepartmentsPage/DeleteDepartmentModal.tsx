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
  type Department,
} from '../../api/departments-api';

/** Collects employee transfers and confirms deletion without changing data until submission. */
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
  const [selected, setSelected] = useState<number[]>([]);
  const [destination, setDestination] = useState<string | null>(null);
  const [transfers, setTransfers] = useState<
    { employeeId: number; departmentId: number }[]
  >([]);
  const [confirm, setConfirm] = useState(false);
  const remaining = (employees.data ?? []).filter(
    (employee) => !transfers.some((item) => item.employeeId === employee.id),
  );
  const close = () => {
    if (!deleting.isLoading) setConfirm(true);
  };
  const save = async () => {
    try {
      await remove({ id: department.id, accessToken, transfers }).unwrap();
      notifications.show({ message: 'Подразделение удалено', color: 'green' });
      onClose();
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        error.status === 409
      ) {
        const [availableDepartments, result] = await Promise.all([
          refreshDepartments(),
          employees.refetch(),
        ]);
        if (result.data) {
          const ids = new Set(result.data.map((employee) => employee.id));
          setTransfers((current) =>
            current.filter(
              (item) =>
                ids.has(item.employeeId) &&
                (!availableDepartments ||
                  availableDepartments.some(
                    (department) => department.id === item.departmentId,
                  )),
            ),
          );
          setSelected([]);
        }
        notifications.show({
          message:
            'Состав подразделения или целевые подразделения изменились. Проверьте распределение.',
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
    <Modal.Stack>
      <Modal
        stackId="delete-department"
        opened
        onClose={close}
        title={`Удаление: ${department.name}`}
        centered
        closeButtonProps={{ 'aria-label': 'Закрыть' }}
      >
        <Stack>
          {employees.isLoading && <Text>Загрузка…</Text>}
          {employees.isError && (
            <Text role="alert">Не удалось загрузить сотрудников</Text>
          )}
          {remaining.length > 0 && (
            <>
              <Checkbox
                label="Выбрать всех"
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
                  label={`${employee.fullName} (${employee.username})${employee.blocked ? ' — заблокирован' : ''}`}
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
                disabled={!selected.length || !destination}
                onClick={() => {
                  setTransfers((current) => [
                    ...current,
                    ...selected.map((employeeId) => ({
                      employeeId,
                      departmentId: Number(destination),
                    })),
                  ]);
                  setSelected([]);
                  setDestination(null);
                }}
              >
                Перевести
              </Button>
            </>
          )}
          {transfers.length > 0 && (
            <>
              <Text fw={600}>Запланированные переводы</Text>
              {transfers.map((transfer) => (
                <Text key={transfer.employeeId}>
                  {
                    employees.data?.find(
                      (employee) => employee.id === transfer.employeeId,
                    )?.fullName
                  }{' '}
                  →{' '}
                  {departments.find((item) => item.id === transfer.departmentId)
                    ?.name ?? 'Подразделение недоступно'}
                </Text>
              ))}
            </>
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={close}>
              Отмена
            </Button>
            <Button
              color="red"
              disabled={
                !employees.data || employees.isFetching || remaining.length > 0
              }
              loading={deleting.isLoading}
              onClick={() => void save()}
            >
              Удалить подразделение
            </Button>
          </Group>
        </Stack>
      </Modal>
      <Modal
        stackId="confirm-delete-close"
        opened={confirm}
        onClose={() => setConfirm(false)}
        title="Отменить распределение?"
        centered
      >
        <Text>Все запланированные переводы будут отменены.</Text>
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setConfirm(false)}>
            Остаться
          </Button>
          <Button onClick={onClose}>Выйти</Button>
        </Group>
      </Modal>
    </Modal.Stack>
  );
}
