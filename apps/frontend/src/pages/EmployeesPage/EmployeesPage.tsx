import { useState } from 'react';
import { skipToken } from '@reduxjs/toolkit/query';
import { useRolesQuery } from '../../api/roles-api';
import { useDepartmentsQuery } from '../../api/departments-api';
import { Button, Group, Select, Text, TextInput } from '@mantine/core';
import { useEmployeesQuery } from '../../api/employees-api';
import { useCurrentAccountQuery } from '../../api/auth-api';
import type { Employee, EmployeeQuery, SortBy } from '../../types/employee';
import type { Role } from '../../types/role';
import { DEFAULT_DIRECTORY_PAGE_SIZE } from '../../constants/pagination';
import {
  DataTable,
  type TableColumn,
} from '../../components/ui/DataTable/DataTable';
import { useTableLoadError } from '../../hooks/useTableLoadError';
import { TablePagination } from '../../components/ui/TablePagination/TablePagination';
import styles from './EmployeesPage.module.css';
import { RegistrationModal } from '../../components/RegistrationModal/RegistrationModal';
import { EditEmployeeModal } from '../../components/EditEmployeeModal/EditEmployeeModal';
import { BlockEmployeeModal } from '../../components/BlockEmployeeModal/BlockEmployeeModal';
import { DeleteEmployeeModal } from '../../components/DeleteEmployeeModal/DeleteEmployeeModal';
import { TableActions } from '../../components/ui/TableActions/TableActions';

export function EmployeesPage({
  accessToken,
  role,
}: {
  accessToken: string;
  role?: string;
}) {
  const [registering, setRegistering] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [blocking, setBlocking] = useState<Employee | null>(null);
  const [deleting, setDeleting] = useState<Employee | null>(null);
  const [created, setCreated] = useState(false);
  const account = useCurrentAccountQuery(
    role === 'ADMIN' ? accessToken : skipToken,
  );
  const [blockPending, setBlockPending] = useState(false);
  const [query, setQuery] = useState<EmployeeQuery>({
    page: 1,
    pageSize: DEFAULT_DIRECTORY_PAGE_SIZE,
    sortBy: 'fullName',
    order: 'asc',
  });
  const { data, isLoading, isFetching, isError, refetch } = useEmployeesQuery({
    params: query,
    accessToken,
  });
  const refreshAfterRemoval = async () => {
    const refreshed = (await refetch()).data;
    if (
      refreshed &&
      query.page > 1 &&
      refreshed.items.length === 0 &&
      refreshed.total > 0
    ) {
      setQuery((current) =>
        current.page > 1 ? { ...current, page: current.page - 1 } : current,
      );
    }
  };
  useTableLoadError(isError, 'Не удалось загрузить список сотрудников');
  const departments = useDepartmentsQuery(accessToken);
  const roles = useRolesQuery(accessToken);
  useTableLoadError(departments.isError, 'Не удалось загрузить подразделения');
  useTableLoadError(roles.isError, 'Не удалось загрузить роли');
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
  const pages = data?.pages ?? 1;
  return (
    <div className={styles.page}>
      {registering && role === 'ADMIN' && (
        <RegistrationModal
          accessToken={accessToken}
          onClose={() => setRegistering(false)}
          onSuccess={(username) => {
            setQuery((current) => ({
              page: 1,
              pageSize: current.pageSize,
              usernameExact: username,
            }));
            setRegistering(false);
            setCreated(true);
          }}
        />
      )}
      {editing && role === 'ADMIN' && (
        <EditEmployeeModal
          employee={editing}
          accessToken={accessToken}
          onClose={() => setEditing(null)}
          onUnavailable={() => {
            setEditing(null);
            void refetch();
          }}
        />
      )}
      {blocking && role === 'ADMIN' && (
        <BlockEmployeeModal
          employee={blocking}
          accessToken={accessToken}
          onPendingChange={setBlockPending}
          onClose={() => setBlocking(null)}
        />
      )}
      {deleting && role === 'ADMIN' && (
        <DeleteEmployeeModal
          employee={deleting}
          accessToken={accessToken}
          onClose={() => setDeleting(null)}
          onListChanged={refreshAfterRemoval}
        />
      )}
      <DataTable
        rowClassName={(item) => (item.blocked ? styles.blockedRow : undefined)}
        title="Сотрудники"
        visibleRows={query.pageSize}
        scrollResetKey={`${query.page}:${query.pageSize}`}
        columns={columns}
        showEmptyState={data !== undefined && !isFetching && !isError}
        records={data?.items ?? []}
        recordKey={(x) => x.id}
        actions={
          role === 'ADMIN'
            ? (item) => {
                const currentId = account.data?.id;
                const isOwnRow =
                  currentId !== undefined && currentId === item.id;
                return (
                  <TableActions
                    onEdit={() => setEditing(item)}
                    onToggleBlock={
                      isOwnRow ? undefined : () => setBlocking(item)
                    }
                    onDelete={isOwnRow ? undefined : () => setDeleting(item)}
                    blocked={item.blocked}
                    blockDisabled={blockPending && blocking?.id === item.id}
                  />
                );
              }
            : undefined
        }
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
          </>
        }
        footer={
          <TablePagination
            total={data?.total ?? 0}
            pages={pages}
            page={query.page}
            onChange={(page) => setQuery((q) => ({ ...q, page }))}
            pageSize={query.pageSize}
            onPageSizeChange={(pageSize) => change({ pageSize })}
          />
        }
      />
    </div>
  );
}
