import { useState } from 'react';
import {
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

export function DepartmentsPage({
  accessToken,
  role,
}: {
  accessToken: string;
  role?: string;
}) {
  const departments = useDepartmentsQuery(accessToken);
  const [create, creating] = useCreateDepartmentMutation();
  const [update, updating] = useUpdateDepartmentMutation();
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
                <Button variant="subtle" onClick={() => open(item)}>
                  Изменить
                </Button>
              )
            : undefined
        }
        footer={
          <Group justify="flex-end">
            <Text>Всего: {filtered.length}</Text>
            <Pagination total={pages} value={currentPage} onChange={setPage} />
          </Group>
        }
      />
      {editing !== undefined && (
        <Modal
          opened
          onClose={close}
          title={editing ? 'Изменить подразделение' : 'Новое подразделение'}
          centered
          closeOnClickOutside={!loading}
          closeOnEscape={!loading}
          withCloseButton={!loading}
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
      )}
      <Modal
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
    </>
  );
}
