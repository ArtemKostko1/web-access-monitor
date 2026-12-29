import { useEffect, useState } from 'react';
import {
  ActionIcon,
  Button,
  NativeSelect,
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
import { useDirectoryList } from '../../hooks/useDirectoryList';
import { DataTable } from '../../components/ui/DataTable/DataTable';
import { DirectoryNameForm } from '../../components/ui/DirectoryNameForm/DirectoryNameForm';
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
  useEffect(() => {
    if (categories.isError)
      notifications.show({
        message: 'Не удалось загрузить категории',
        color: 'red',
      });
  }, [categories.isError]);
  const [create] = useCreateCategoryMutation();
  const [update] = useUpdateCategoryMutation();
  const [categoryType, setCategoryType] = useState('all');
  const [editing, setEditing] = useState<Category | null | undefined>(
    undefined,
  );
  const list = useDirectoryList(
    categories.data ?? [],
    (item) =>
      categoryType === 'all' || (categoryType === 'system') === item.isSystem,
  );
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
              onSort: list.toggleSort,
              sortDirection: list.sort,
            },
          ]}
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
              <div className={styles.filters} data-category-filters>
                <TextInput
                  label="Поиск"
                  value={list.search}
                  onChange={(e) => {
                    list.setSearch(e.currentTarget.value);
                  }}
                />
                <NativeSelect
                  label="Тип категории"
                  value={categoryType}
                  onChange={(event) => {
                    setCategoryType(event.currentTarget.value);
                    list.setPage(1);
                  }}
                  data={[
                    { value: 'all', label: 'Все' },
                    { value: 'system', label: 'Системная' },
                    { value: 'ordinary', label: 'Обычные' },
                  ]}
                />
              </div>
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
                      onClick={() => setEditing(item)}
                    >
                      ✎
                    </ActionIcon>
                  )
              : undefined
          }
          footer={
            <TablePagination
              total={list.total}
              pages={list.pages}
              page={list.currentPage}
              onChange={list.setPage}
            />
          }
        />
      </div>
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
