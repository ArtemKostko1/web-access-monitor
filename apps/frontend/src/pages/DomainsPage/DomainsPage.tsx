import { useState } from 'react';
import {
  Button,
  Group,
  Modal,
  NativeSelect,
  Text,
  TextInput,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useCategoriesQuery } from '../../api/categories-api';
import {
  useDeleteDomainMutation,
  useDomainsQuery,
  useSaveDomainMutation,
} from '../../api/domains-api';
import { getApiErrorMessage } from '../../api/api-error';
import type { Category } from '../../types/category';
import type { Domain } from '../../types/domain';
import {
  DEFAULT_DOMAIN_PAGE_SIZE,
  DOMAIN_PAGE_SIZES,
} from '../../constants/pagination';
import { TableActions } from '../../components/ui/TableActions/TableActions';
import { DataTable } from '../../components/ui/DataTable/DataTable';
import { useTableLoadError } from '../../hooks/useTableLoadError';
import { TablePagination } from '../../components/ui/TablePagination/TablePagination';
import { DirectoryModalForm } from '../../components/ui/DirectoryModalForm/DirectoryModalForm';
import styles from './DomainsPage.module.css';

function toCategoryId(value: string): number | undefined {
  return value === '' ? undefined : Number(value);
}

/** Displays the domain directory and exposes mutations only to administrators. */
export function DomainsPage({
  accessToken,
  role,
}: {
  accessToken: string;
  role?: string;
}) {
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<number | undefined>(undefined);
  const [sort, setSort] = useState<'name' | 'category'>('name');
  const [direction, setDirection] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_DOMAIN_PAGE_SIZE);
  const [editing, setEditing] = useState<Domain | null | undefined>();
  const [removing, setRemoving] = useState<Domain | null>(null);
  const categories = useCategoriesQuery(accessToken);
  const domains = useDomainsQuery({
    token: accessToken,
    search,
    categoryId,
    sort,
    direction,
    page,
    limit,
  });
  const records = domains.data?.items ?? [];
  useTableLoadError(
    domains.isError && records.length > 0,
    'Не удалось загрузить домены',
  );
  const [save] = useSaveDomainMutation();
  const [remove] = useDeleteDomainMutation();
  const toggle = (field: 'name' | 'category') => {
    if (sort === field && direction === 'asc') {
      setDirection('desc');
    } else if (sort === field && direction === 'desc') {
      setSort('name');
      setDirection('asc');
    } else {
      setSort(field);
      setDirection('asc');
    }
    setPage(1);
  };
  return (
    <>
      <DataTable
        title="Домены"
        visibleRows={limit}
        scrollResetKey={`${page}:${limit}`}
        showEmptyState={!domains.isFetching && !domains.isUninitialized}
        records={records}
        recordKey={(item) => item.id}
        headerAction={
          role === 'ADMIN' && (
            <Button onClick={() => setEditing(null)}>Добавить домен</Button>
          )
        }
        columns={[
          {
            key: 'name',
            title: 'Домен',
            render: (item) => (
              <>
                {item.category.isSystem && (
                  <span
                    aria-label="Не определено"
                    style={{
                      color: 'var(--mantine-color-yellow-text)',
                      marginRight: 8,
                    }}
                  >
                    ●
                  </span>
                )}
                {item.name}
              </>
            ),
            onSort: () => toggle('name'),
            sortDirection: sort === 'name' ? direction : undefined,
          },
          {
            key: 'category',
            title: 'Категория',
            render: (item) => item.category.name,
            onSort: () => toggle('category'),
            sortDirection: sort === 'category' ? direction : undefined,
          },
        ]}
        tools={
          <div className={styles.filters}>
            <TextInput
              label="Поиск"
              value={search}
              onChange={(e) => {
                setSearch(e.currentTarget.value);
                setPage(1);
              }}
            />
            <NativeSelect
              label="Категория"
              value={categoryId === undefined ? '' : String(categoryId)}
              onChange={(e) => {
                setCategoryId(toCategoryId(e.currentTarget.value));
                setPage(1);
              }}
              data={[
                { value: '', label: 'Все' },
                ...(categories.data ?? []).map((c) => ({
                  value: String(c.id),
                  label: c.name,
                })),
              ]}
            />
          </div>
        }
        actions={
          role === 'ADMIN'
            ? (item) => (
                <TableActions
                  onEdit={() => setEditing(item)}
                  onDelete={() => setRemoving(item)}
                />
              )
            : undefined
        }
        footer={
          <TablePagination
            total={domains.data?.total ?? 0}
            pages={Math.max(1, Math.ceil((domains.data?.total ?? 0) / limit))}
            page={page}
            onChange={setPage}
            pageSize={limit}
            pageSizeOptions={DOMAIN_PAGE_SIZES}
            onPageSizeChange={(value) => {
              setLimit(value);
              setPage(1);
            }}
          />
        }
      />
      {editing !== undefined && (
        <DomainForm
          initial={editing}
          categories={categories.data ?? []}
          onClose={() => setEditing(undefined)}
          save={(name, selectedCategoryId) =>
            save({
              token: accessToken,
              id: editing?.id,
              name,
              categoryId: selectedCategoryId,
            }).unwrap()
          }
        />
      )}
      <Modal
        opened={!!removing}
        onClose={() => setRemoving(null)}
        title="Удалить домен?"
        centered
      >
        <Text>{removing?.name}</Text>
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setRemoving(null)}>
            Отмена
          </Button>
          <Button
            color="red"
            onClick={async () => {
              if (!removing) return;
              try {
                await remove({ token: accessToken, id: removing.id }).unwrap();
                setRemoving(null);
                const remainingTotal = Math.max(
                  0,
                  (domains.currentData?.total ?? 0) - 1,
                );
                const lastPage = Math.max(1, Math.ceil(remainingTotal / limit));
                if (page > lastPage) setPage(lastPage);
                notifications.show({ message: 'Домен удалён', color: 'green' });
              } catch {
                notifications.show({
                  message: 'Не удалось удалить домен',
                  color: 'red',
                });
              }
            }}
          >
            Удалить
          </Button>
        </Group>
      </Modal>
    </>
  );
}

function DomainForm({
  initial,
  categories,
  onClose,
  save,
}: {
  initial: Domain | null;
  categories: Category[];
  onClose: () => void;
  save: (name: string, categoryId?: number) => Promise<unknown>;
}) {
  const initialCategory =
    initial && !initial.category.isSystem ? String(initial.category.id) : '';
  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState(initialCategory);
  const [error, setError] = useState('');
  const submit = async () => {
    try {
      await save(name, toCategoryId(category));
      onClose();
      notifications.show({
        message: initial ? 'Домен изменён' : 'Домен создан',
        color: 'green',
      });
    } catch (failure) {
      const message =
        getApiErrorMessage(failure) ?? 'Не удалось сохранить домен';
      setError(message);
      notifications.show({ message, color: 'red' });
    }
  };
  return (
    <DirectoryModalForm
      title={initial ? 'Изменить домен' : 'Новый домен'}
      stackId="domain-form"
      discardStackId="domain-discard"
      isDirty={name !== (initial?.name ?? '') || category !== initialCategory}
      onClose={onClose}
      onSubmit={submit}
    >
      <TextInput
        label="Домен"
        value={name}
        onChange={(e) => {
          setName(e.currentTarget.value);
          setError('');
        }}
        error={error}
        required
      />
      <NativeSelect
        label="Категория"
        value={category}
        onChange={(e) => setCategory(e.currentTarget.value)}
        data={[
          { value: '', label: 'Не определено' },
          ...categories
            .filter((c) => !c.isSystem)
            .map((c) => ({ value: String(c.id), label: c.name })),
        ]}
      />
    </DirectoryModalForm>
  );
}
