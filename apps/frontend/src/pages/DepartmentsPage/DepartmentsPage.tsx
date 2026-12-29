import { useEffect, useState } from 'react';
import {
  ActionIcon,
  Button,
  Group,
  Modal,
  Pagination,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  useCreateDepartmentMutation,
  useDepartmentsQuery,
  useUpdateDepartmentMutation,
  type Department,
} from '../../api/departments-api';
import { DataTable } from '../../components/ui/DataTable/DataTable';
import styles from './DepartmentsPage.module.css';
import { DeleteDepartmentModal } from './DeleteDepartmentModal';

/** Displays the department directory; administrators can create, rename and delete entries. */
export function DepartmentsPage({
  accessToken,
  role,
}: {
  accessToken: string;
  role?: string;
}) {
  const departments = useDepartmentsQuery(accessToken);
  useEffect(() => {
    if (departments.isError) {
      notifications.show({
        message: 'Не удалось загрузить подразделения',
        color: 'red',
      });
    }
  }, [departments.isError]);
  const [create, creating] = useCreateDepartmentMutation();
  const [update, updating] = useUpdateDepartmentMutation();
  const [deleting, setDeleting] = useState<Department | null>(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Department | null | undefined>(
    undefined,
  );
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const loading = creating.isLoading || updating.isLoading;
  const close = () => {
    if (loading) return;
    if (name !== (editing?.name ?? '')) setConfirm(true);
    else setEditing(undefined);
  };
  const submit = async () => {
    if (!name.trim()) {
      setError('Обязательное поле');
      return;
    }
    try {
      if (editing) await update({ accessToken, id: editing.id, name }).unwrap();
      else await create({ accessToken, name }).unwrap();
      setEditing(undefined);
      notifications.show({
        message: editing ? 'Подразделение изменено' : 'Подразделение создано',
        color: 'green',
      });
    } catch (failure) {
      const conflict =
        typeof failure === 'object' &&
        failure !== null &&
        'status' in failure &&
        failure.status === 409;
      const message = conflict
        ? 'Подразделение с таким названием уже существует'
        : 'Не удалось сохранить подразделение';
      setError(message);
      notifications.show({ message, color: 'red' });
    }
  };
  const filtered = (departments.data ?? [])
    .filter((item) =>
      item.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
    )
    .slice()
    .sort(
      (a, b) => a.name.localeCompare(b.name, 'ru') * (sort === 'asc' ? 1 : -1),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / 20));
  const currentPage = Math.min(page, pages);
  const open = (item: Department | null) => {
    setEditing(item);
    setName(item?.name ?? '');
    setError('');
  };
  return (
    <>
      <div
        className={`${styles.table} ${role === 'ADMIN' ? styles.withActions : ''}`}
      >
        <DataTable
          title="Подразделения"
          columns={[
            {
              key: 'name',
              title: 'Название',
              render: (item: Department) => item.name,
              onSort: () => setSort(sort === 'asc' ? 'desc' : 'asc'),
              sortDirection: sort,
            },
          ]}
          records={filtered.slice((currentPage - 1) * 20, currentPage * 20)}
          recordKey={(item) => item.id}
          headerAction={
            role === 'ADMIN' && (
              <Button onClick={() => open(null)}>Добавить подразделение</Button>
            )
          }
          tools={
            <>
              <TextInput
                label="Поиск"
                value={search}
                onChange={(e) => {
                  setSearch(e.currentTarget.value);
                  setPage(1);
                }}
              />
              {departments.isLoading && <Text>Загрузка…</Text>}
              {departments.isError && (
                <Text role="alert">Не удалось загрузить подразделения</Text>
              )}
            </>
          }
          actions={
            role === 'ADMIN'
              ? (item) => (
                  <Group gap={4} justify="center">
                    <ActionIcon
                      variant="subtle"
                      aria-label="Изменить"
                      title="Изменить"
                      onClick={() => open(item)}
                    >
                      <svg
                        aria-hidden="true"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
                      </svg>
                    </ActionIcon>
                    <ActionIcon
                      aria-label="Удалить"
                      title="Удалить"
                      color="red"
                      variant="subtle"
                      onClick={() => setDeleting(item)}
                    >
                      ×
                    </ActionIcon>
                  </Group>
                )
              : undefined
          }
          footer={
            <Group justify="flex-end">
              <Text>Всего: {filtered.length}</Text>
              <Pagination
                total={pages}
                value={currentPage}
                onChange={setPage}
              />
            </Group>
          }
        />
      </div>
      {deleting && (
        <DeleteDepartmentModal
          department={deleting}
          departments={departments.data ?? []}
          accessToken={accessToken}
          refreshDepartments={async () => {
            const result = await departments.refetch();
            return result.isError ? undefined : result.data;
          }}
          onClose={() => setDeleting(null)}
        />
      )}
      <Modal.Stack>
        <Modal
          stackId="department-form"
          opened={editing !== undefined}
          onClose={close}
          title={editing ? 'Изменить подразделение' : 'Новое подразделение'}
          centered
          closeOnClickOutside={!loading}
          closeOnEscape={!loading}
          withCloseButton={!loading}
          closeButtonProps={{ 'aria-label': 'Закрыть' }}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <Stack>
              <TextInput
                label="Название"
                value={name}
                onChange={(event) => {
                  setName(event.currentTarget.value);
                  setError('');
                }}
                error={error}
              />
              <Group justify="flex-end">
                <Button variant="default" onClick={close} disabled={loading}>
                  Отмена
                </Button>
                <Button type="submit" loading={loading}>
                  Сохранить
                </Button>
              </Group>
            </Stack>
          </form>
        </Modal>
        <Modal
          stackId="discard-confirmation"
          opened={confirm}
          onClose={() => setConfirm(false)}
          title="Несохранённые изменения"
          centered
        >
          <Text>Выйти без сохранения изменений?</Text>
          <Group justify="flex-end" mt="md">
            <Button variant="default" onClick={() => setConfirm(false)}>
              Остаться
            </Button>
            <Button
              onClick={() => {
                setConfirm(false);
                setEditing(undefined);
              }}
            >
              Выйти
            </Button>
          </Group>
        </Modal>
      </Modal.Stack>
    </>
  );
}
