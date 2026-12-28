import { useState } from 'react';
import { Button, Group, Select, Text, TextInput } from '@mantine/core';
import {
  useEmployeesQuery,
  type Employee,
  type EmployeeQuery,
  type Role,
  type SortBy,
} from '../../api/employees-api';
import {
  DataTable,
  type TableColumn,
} from '../../components/ui/DataTable/DataTable';
import styles from './EmployeesPage.module.css';

export function EmployeesPage({ accessToken }: { accessToken: string }) {
  const [query, setQuery] = useState<EmployeeQuery>({
    page: 1,
    pageSize: 20,
    sortBy: 'fullName',
    order: 'asc',
  });
  const { data, isLoading, isError } = useEmployeesQuery({
    params: query,
    accessToken,
  });
  const change = (patch: Partial<EmployeeQuery>) =>
    setQuery((current) => ({ ...current, ...patch, page: 1 }));
  const sort = (field: SortBy) =>
    change({
      sortBy: field,
      order: query.sortBy === field && query.order === 'asc' ? 'desc' : 'asc',
    });
  const column = (
    key: SortBy,
    title: string,
    render: (item: Employee) => string,
  ): TableColumn<Employee> => ({
    key,
    title,
    type: key === 'createdAt' ? 'date' : 'text',
    render,
    onSort: () => sort(key),
    sortDirection: query.sortBy === key ? query.order : undefined,
  });
  const columns: TableColumn<Employee>[] = [
    column('fullName', 'ФИО', (x) => x.fullName),
    column('username', 'Логин', (x) => x.username),
    column('department', 'Подразделение', (x) => x.department),
    column('role', 'Роль', (x) => x.role),
    {
      key: 'blocked',
      title: 'Состояние',
      render: (x) => (x.blocked ? 'Заблокирован' : 'Активен'),
    },
    column('createdAt', 'Дата создания', (x) =>
      new Date(x.createdAt).toLocaleDateString('ru-RU'),
    ),
  ];
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / query.pageSize));
  return (
    <div className={styles.page}>
      <DataTable
        title="Сотрудники"
        columns={columns}
        records={data?.items ?? []}
        recordKey={(x) => x.id}
        tools={
          <>
            <Group align="end">
              <TextInput
                label="ФИО"
                value={query.fullName ?? ''}
                onChange={(e) =>
                  change({ fullName: e.currentTarget.value || undefined })
                }
              />
              <TextInput
                label="Логин"
                value={query.username ?? ''}
                onChange={(e) =>
                  change({ username: e.currentTarget.value || undefined })
                }
              />
              <TextInput
                label="Подразделение"
                value={query.department ?? ''}
                onChange={(e) =>
                  change({ department: e.currentTarget.value || undefined })
                }
              />
              <Select
                label="Роль"
                clearable
                data={['ADMIN', 'ANALYST', 'EMPLOYEE']}
                value={query.role ?? null}
                onChange={(v) =>
                  change({ role: (v as Role | null) ?? undefined })
                }
              />
              <Select
                label="Состояние"
                clearable
                data={[
                  { value: 'false', label: 'Активен' },
                  { value: 'true', label: 'Заблокирован' },
                ]}
                value={
                  query.blocked === undefined ? null : String(query.blocked)
                }
                onChange={(v) =>
                  change({ blocked: v === null ? undefined : v === 'true' })
                }
              />
            </Group>
            {isLoading && <Text>Загрузка…</Text>}
            {isError && (
              <Text role="alert">Не удалось загрузить список сотрудников</Text>
            )}
          </>
        }
        footer={
          <Group>
            <Button
              disabled={query.page <= 1}
              onClick={() => setQuery((q) => ({ ...q, page: q.page - 1 }))}
            >
              Назад
            </Button>
            <Text>
              Страница {query.page} из {pages}. Всего: {data?.total ?? 0}
            </Text>
            <Button
              disabled={query.page >= pages}
              onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}
            >
              Вперёд
            </Button>
          </Group>
        }
      />
    </div>
  );
}
