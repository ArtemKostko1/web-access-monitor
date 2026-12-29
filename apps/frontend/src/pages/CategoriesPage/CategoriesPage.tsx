import { useEffect, useState } from 'react';
import {
  ActionIcon,
  Button,
  Group,
  Modal,
  NativeSelect,
  Pagination,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  useCategoriesQuery,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  type Category,
} from '../../api/categories-api';
import { DataTable } from '../../components/ui/DataTable/DataTable';
import styles from '../DepartmentsPage/DepartmentsPage.module.css';

export function CategoriesPage({
  accessToken,
  role,
}: {
  accessToken: string;
  role?: string;
}) {
  const categories = useCategoriesQuery(accessToken);
  const [create, creating] = useCreateCategoryMutation();
  const [update, updating] = useUpdateCategoryMutation();
  const [search, setSearch] = useState('');
  const [categoryType, setCategoryType] = useState('all');
  const [sort, setSort] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Category | null | undefined>(
    undefined,
  );
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const loading = creating.isLoading || updating.isLoading;
  useEffect(() => {
    if (categories.isError)
      notifications.show({
        message: 'Не удалось загрузить категории',
        color: 'red',
      });
  }, [categories.isError]);
  const close = () => {
    if (loading) return;
    if (name !== (editing?.name ?? '')) setConfirm(true);
    else setEditing(undefined);
  };
  const open = (item: Category | null) => {
    setEditing(item);
    setName(item?.name ?? '');
    setError('');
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
        message: editing ? 'Категория изменена' : 'Категория создана',
        color: 'green',
      });
    } catch (failure) {
      const conflict =
        typeof failure === 'object' &&
        failure !== null &&
        'status' in failure &&
        failure.status === 409;
      const message = conflict
        ? 'Категория с таким названием уже существует'
        : 'Не удалось сохранить категорию';
      setError(message);
      notifications.show({ message, color: 'red' });
    }
  };
  const filtered = (categories.data ?? [])
    .filter(
      (item) =>
        categoryType === 'all' || (categoryType === 'system') === item.isSystem,
    )
    .filter((item) =>
      item.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
    )
    .slice()
    .sort(
      (a, b) => a.name.localeCompare(b.name, 'ru') * (sort === 'asc' ? 1 : -1),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / 20));
  const currentPage = Math.min(page, pages);
  return (
    <>
      <div
        className={`${styles.table} ${role === 'ADMIN' ? styles.withActions : ''}`}
      >
        <DataTable
          title="Категории ресурсов"
          columns={[
            {
              key: 'name',
              title: 'Название',
              render: (item: Category) => item.name,
              onSort: () => setSort(sort === 'asc' ? 'desc' : 'asc'),
              sortDirection: sort,
            },
          ]}
          records={filtered.slice((currentPage - 1) * 20, currentPage * 20)}
          recordKey={(item) => item.id}
          headerAction={
            role === 'ADMIN' && (
              <Button onClick={() => open(null)}>Добавить категорию</Button>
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
              <NativeSelect
                label="Тип категории"
                value={categoryType}
                onChange={(event) => {
                  setCategoryType(event.currentTarget.value);
                  setPage(1);
                }}
                data={[
                  { value: 'all', label: 'Все' },
                  { value: 'system', label: 'Системная' },
                  { value: 'ordinary', label: 'Обычные' },
                ]}
              />
              {categories.isLoading && <Text>Загрузка…</Text>}
              {categories.isError && (
                <Text role="alert">Не удалось загрузить категории</Text>
              )}
            </>
          }
          actions={
            role === 'ADMIN'
              ? (item) =>
                  !item.isSystem && (
                    <ActionIcon
                      variant="subtle"
                      aria-label="Изменить"
                      title="Изменить"
                      onClick={() => open(item)}
                    >
                      ✎
                    </ActionIcon>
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
      <Modal.Stack>
        <Modal
          stackId="category-form"
          opened={editing !== undefined}
          onClose={close}
          title={editing ? 'Изменить категорию' : 'Новая категория'}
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
