import { useState } from 'react';
import { useRolesQuery } from '../../api/roles-api';
import { useDepartmentsQuery } from '../../api/departments-api';
import {
  ActionIcon,
  Button,
  Group,
  Select,
  Text,
  TextInput,
} from '@mantine/core';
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
import { RegistrationModal } from '../../components/RegistrationModal/RegistrationModal';

export function EmployeesPage({
  accessToken,
  role,
}: {
  accessToken: string;
  role?: string;
}) {
  const [registering, setRegistering] = useState(false);
  const [created, setCreated] = useState(false);
  const [query, setQuery] = useState<EmployeeQuery>({
    page: 1,
    pageSize: 20,
  });
  const { data, isLoading, isError } = useEmployeesQuery({
    params: query,
    accessToken,
  });
  const departments = useDepartmentsQuery(accessToken);
  const roles = useRolesQuery(accessToken);
  const change = (patch: Partial<EmployeeQuery>) =>
    setQuery((current) => ({ ...current, ...patch, page: 1 }));
  const sort = (field: SortBy) =>
    change(
      query.sortBy !== field
        ? { sortBy: field, order: 'asc' }
        : query.order === 'asc'
          ? { sortBy: field, order: 'desc' }
          : { sortBy: undefined, order: undefined },
    );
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
    column('role', 'Роль', (x) => x.roleTitle),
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
      {registering && role === 'ADMIN' && (
        <RegistrationModal
          accessToken={accessToken}
          onClose={() => setRegistering(false)}
          onSuccess={(username) => {
            setQuery({ page: 1, pageSize: 20, usernameExact: username });
            setRegistering(false);
            setCreated(true);
          }}
        />
      )}
      <DataTable
        title="Сотрудники"
        columns={columns}
        records={data?.items ?? []}
        recordKey={(x) => x.id}
        headerAction={
          role === 'ADMIN' && (
            <Button
              onClick={() => {
                setCreated(false);
                setRegistering(true);
              }}
            >
              Добавить сотрудника
            </Button>
          )
        }
        tools={
          <>
            {created && <Text role="status">Сотрудник создан</Text>}
            <Group align="end" className={styles.filters}>
              <TextInput
                label="ФИО"
                value={query.fullName ?? ''}
                onChange={(e) =>
                  change({ fullName: e.currentTarget.value || undefined })
                }
              />
              <TextInput
                label="Логин"
                value={query.usernameExact ?? query.username ?? ''}
                onChange={(e) =>
                  change({
                    username: e.currentTarget.value || undefined,
                    usernameExact: undefined,
                  })
                }
              />
              <Select
                label="Подразделение"
                clearable
                searchable
                disabled={departments.isLoading || departments.isError}
                data={(departments.data ?? []).map(({ id, name }) => ({
                  value: String(id),
                  label: name,
                }))}
                value={
                  query.departmentId === undefined
                    ? null
                    : String(query.departmentId)
                }
                onChange={(v) =>
                  change({ departmentId: v === null ? undefined : Number(v) })
                }
                error={
                  departments.isError
                    ? 'Не удалось загрузить подразделения'
                    : undefined
                }
              />
              {departments.isError && (
                <Button
                  variant="subtle"
                  onClick={() => void departments.refetch()}
                >
                  Повторить загрузку подразделений
                </Button>
              )}
              <Select
                label="Роль"
                clearable
                data={(roles.data ?? []).map(({ code, title }) => ({
                  value: code,
                  label: title,
                }))}
                disabled={roles.isLoading || roles.isError}
                error={roles.isError ? 'Не удалось загрузить роли' : undefined}
                value={query.role ?? null}
                onChange={(v) =>
                  change({ role: (v as Role | null) ?? undefined })
                }
              />
              {roles.isError && (
                <Button variant="subtle" onClick={() => void roles.refetch()}>
                  Повторить загрузку ролей
                </Button>
              )}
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
          <Group justify="flex-end">
            <ActionIcon
              aria-label="Назад"
              variant="default"
              disabled={query.page <= 1}
              onClick={() => setQuery((q) => ({ ...q, page: q.page - 1 }))}
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="m15 18-6-6 6-6" />
              </svg>
            </ActionIcon>
            <Text>
              Страница {query.page} из {pages}. Всего: {data?.total ?? 0}
            </Text>
            <ActionIcon
              aria-label="Вперёд"
              variant="default"
              disabled={query.page >= pages}
              onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="m9 18 6-6-6-6" />
              </svg>
            </ActionIcon>
          </Group>
        }
      />
    </div>
  );
}
