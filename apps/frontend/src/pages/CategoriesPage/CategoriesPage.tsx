import { useState } from 'react';
import {
  ActionIcon,
  Button,
  Group,
  Modal,
  NativeSelect,
  Text,
  TextInput,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  useCategoriesQuery,
  useCreateCategoryMutation,
  useDeleteCategoryMutation,
  useUpdateCategoryMutation,
  type Category,
} from '../../api/categories-api';
import { useDirectoryList } from '../../hooks/useDirectoryList';
import { DataTable } from '../../components/ui/DataTable/DataTable';
import { DirectoryNameForm } from '../../components/ui/DirectoryNameForm/DirectoryNameForm';
import { useTableLoadError } from '../../hooks/useTableLoadError';
import { TablePagination } from '../../components/ui/TablePagination/TablePagination';
import styles from './CategoriesPage.module.css';

/** Displays categories to authorized roles and exposes editing to administrators. */
export function CategoriesPage({
  accessToken,
  role,
}: {
  accessToken: string;
  role?: string;
}) {
  const categories = useCategoriesQuery(accessToken);
  useTableLoadError(categories.isError, 'Не удалось загрузить категории');
  const [create] = useCreateCategoryMutation();
  const [update] = useUpdateCategoryMutation();
  const [remove, { isLoading: removing }] = useDeleteCategoryMutation();
  const [selected, setSelected] = useState<Category | null>(null);
  const [replacement, setReplacement] = useState('');
  const [confirmClose, setConfirmClose] = useState(false);
  const closeDelete = () => {
    if (removing) return;
    if (replacement) setConfirmClose(true);
    else setSelected(null);
  };
  const [editing, setEditing] = useState<Category | null | undefined>(
    undefined,
  );
  const list = useDirectoryList(categories.data ?? [], (item) => item.isSystem);
  return (
    <>
      <div className={styles.table}>
        <DataTable
          title="Категории ресурсов"
          columns={[
            {
              key: 'name',
              title: 'Название',
              render: (item: Category) => item.name,
              onSort: list.toggleSort,
              sortDirection: list.sort,
            },
          ]}
          scrollResetKey={`${list.currentPage}:${list.pageSize}`}
          showEmptyState={
            categories.data !== undefined &&
            !categories.isFetching &&
            !categories.isError
          }
          records={list.records}
          recordKey={(item) => item.id}
          headerAction={
            role === 'ADMIN' && (
              <Button onClick={() => setEditing(null)}>
                Добавить категорию
              </Button>
            )
          }
          tools={
            <>
              <TextInput
                label="Поиск"
                value={list.search}
                onChange={(event) => list.setSearch(event.currentTarget.value)}
              />
              {categories.isLoading && <Text>Загрузка…</Text>}
            </>
          }
          actions={
            role === 'ADMIN'
              ? (item) =>
                  !item.isSystem && (
                    <Group gap={0}>
                      <ActionIcon
                        variant="subtle"
                        aria-label="Изменить"
                        title="Изменить"
                        onClick={() => setEditing(item)}
                      >
                        ✎
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        aria-label="Удалить"
                        title="Удалить"
                        onClick={() => {
                          setReplacement('');
                          setSelected(item);
                        }}
                      >
                        ×
                      </ActionIcon>
                    </Group>
                  )
              : undefined
          }
          footer={
            <TablePagination
              total={list.total}
              pages={list.pages}
              page={list.currentPage}
              onChange={list.setPage}
              pageSize={list.pageSize}
              onPageSizeChange={list.setPageSize}
            />
          }
        />
      </div>
      <Modal.Stack>
        <Modal
          stackId="category-delete"
          opened={!!selected}
          onClose={closeDelete}
          title="Удалить категорию?"
          centered
        >
          <Text>{selected?.name}</Text>
          <NativeSelect
            label="Категория замены"
            value={replacement}
            onChange={(event) => setReplacement(event.currentTarget.value)}
            data={[
              { value: '', label: 'Не определено' },
              ...(categories.data ?? [])
                .filter(
                  (category) =>
                    !category.isSystem && category.id !== selected?.id,
                )
                .map((category) => ({
                  value: String(category.id),
                  label: category.name,
                })),
            ]}
          />
          <Group justify="flex-end" mt="md">
            <Button variant="default" disabled={removing} onClick={closeDelete}>
              Отмена
            </Button>
            <Button
              color="red"
              loading={removing}
              onClick={async () => {
                if (!selected) return;
                try {
                  await remove({
                    accessToken,
                    id: selected.id,
                    ...(replacement && {
                      replacementCategoryId: Number(replacement),
                    }),
                  }).unwrap();
                  setSelected(null);
                  notifications.show({
                    message: 'Категория удалена',
                    color: 'green',
                  });
                } catch {
                  notifications.show({
                    message: 'Не удалось удалить категорию',
                    color: 'red',
                  });
                }
              }}
            >
              Подтвердить удаление
            </Button>
          </Group>
        </Modal>
        <Modal
          stackId="category-discard"
          opened={confirmClose}
          onClose={() => setConfirmClose(false)}
          title="Несохранённые изменения"
        >
          <Text>Выйти без сохранения изменений?</Text>
          <Group justify="flex-end" mt="md">
            <Button variant="default" onClick={() => setConfirmClose(false)}>
              Остаться
            </Button>
            <Button
              onClick={() => {
                setConfirmClose(false);
                setSelected(null);
              }}
            >
              Выйти
            </Button>
          </Group>
        </Modal>
      </Modal.Stack>
      {editing !== undefined && (
        <DirectoryNameForm
          initialName={editing?.name ?? ''}
          title={editing ? 'Изменить категорию' : 'Новая категория'}
          successMessage={editing ? 'Категория изменена' : 'Категория создана'}
          conflictMessage={'Категория с таким названием уже существует'}
          failureMessage={'Не удалось сохранить категорию'}
          save={(name) =>
            editing
              ? update({ accessToken, id: editing.id, name }).unwrap()
              : create({ accessToken, name }).unwrap()
          }
          onClose={() => setEditing(undefined)}
        />
      )}
    </>
  );
}
