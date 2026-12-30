import { useEffect, useState } from "react";
import {
  ActionIcon,
  Button,
  Group,
  Modal,
  NativeSelect,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useCategoriesQuery } from "../../api/categories-api";
import {
  useDeleteDomainMutation,
  useDomainsQuery,
  useSaveDomainMutation,
  type Domain,
} from "../../api/domains-api";
import { DataTable } from "../../components/ui/DataTable/DataTable";
import { useTableLoadError } from "../../hooks/useTableLoadError";
import { TablePagination } from "../../components/ui/TablePagination/TablePagination";
import styles from "./DomainsPage.module.css";

/** Displays the domain directory and exposes mutations only to administrators. */
export function DomainsPage({
  accessToken,
  role,
}: {
  accessToken: string;
  role?: string;
}) {
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [sort, setSort] = useState("name");
  const [direction, setDirection] = useState("asc");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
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
  useEffect(() => {
    if (!domains.isFetching && !domains.isError && domains.currentData) {
      const lastPage = Math.max(
        1,
        Math.ceil(domains.currentData.total / limit),
      );
      if (page > lastPage) setPage(lastPage);
    }
  }, [domains.currentData, domains.isFetching, domains.isError, limit, page]);
  const records = domains.data?.items ?? [];
  useTableLoadError(
    domains.isError && records.length > 0,
    "Не удалось загрузить домены",
  );
  const [save] = useSaveDomainMutation();
  const [remove] = useDeleteDomainMutation();
  const toggle = (field: string) => {
    setDirection(sort === field && direction === "asc" ? "desc" : "asc");
    setSort(field);
    setPage(1);
  };
  return (
    <>
      <DataTable
        title="Домены"
        scrollResetKey={`${page}:${limit}`}
        showEmptyState={!domains.isFetching && !domains.isUninitialized}
        records={records}
        recordKey={(item) => item.id}
        headerAction={
          role === "ADMIN" && (
            <Button onClick={() => setEditing(null)}>Добавить домен</Button>
          )
        }
        columns={[
          {
            key: "name",
            title: "Домен",
            render: (item) => (
              <>
                {item.category.isSystem && (
                  <span
                    aria-label="Не определено"
                    style={{ color: "#e5a000", marginRight: 8 }}
                  >
                    ●
                  </span>
                )}
                {item.name}
              </>
            ),
            onSort: () => toggle("name"),
            sortDirection:
              sort === "name" ? (direction as "asc" | "desc") : undefined,
          },
          {
            key: "category",
            title: "Категория",
            render: (item) => item.category.name,
            onSort: () => toggle("category"),
            sortDirection:
              sort === "category" ? (direction as "asc" | "desc") : undefined,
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
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.currentTarget.value);
                setPage(1);
              }}
              data={[
                { value: "", label: "Все" },
                ...(categories.data ?? []).map((c) => ({
                  value: String(c.id),
                  label: c.name,
                })),
              ]}
            />
          </div>
        }
        actions={
          role === "ADMIN"
            ? (item) => (
                <Group gap={0}>
                  <ActionIcon
                    aria-label="Изменить"
                    variant="subtle"
                    onClick={() => setEditing(item)}
                  >
                    ✎
                  </ActionIcon>
                  <ActionIcon
                    aria-label="Удалить"
                    variant="subtle"
                    onClick={() => setRemoving(item)}
                  >
                    ×
                  </ActionIcon>
                </Group>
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
          save={(name, selected) =>
            save({
              token: accessToken,
              id: editing?.id,
              name,
              categoryId: selected ? Number(selected) : undefined,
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
                notifications.show({ message: "Домен удалён", color: "green" });
              } catch {
                notifications.show({
                  message: "Не удалось удалить домен",
                  color: "red",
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
  categories: { id: number; name: string; isSystem: boolean }[];
  onClose: () => void;
  save: (name: string, category: string) => Promise<unknown>;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState(
    initial && !initial.category.isSystem ? String(initial.category.id) : "",
  );
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const close = () => {
    if (loading) return;
    if (
      name !== (initial?.name ?? "") ||
      category !==
        (initial && !initial.category.isSystem
          ? String(initial.category.id)
          : "")
    )
      setConfirm(true);
    else onClose();
  };
  return (
    <Modal.Stack>
      <Modal
        stackId="domain-form"
        opened
        onClose={close}
        title={initial ? "Изменить домен" : "Новый домен"}
        centered
      >
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            setLoading(true);
            try {
              await save(name, category);
              onClose();
              notifications.show({
                message: initial ? "Домен изменён" : "Домен создан",
                color: "green",
              });
            } catch (failure) {
              const data =
                typeof failure === "object" &&
                failure !== null &&
                "data" in failure
                  ? failure.data
                  : undefined;
              const message =
                typeof data === "object" &&
                data !== null &&
                "message" in data &&
                typeof data.message === "string"
                  ? data.message
                  : "Не удалось сохранить домен";
              setError(message);
              notifications.show({ message, color: "red" });
            } finally {
              setLoading(false);
            }
          }}
        >
          <Stack>
            <TextInput
              label="Домен"
              value={name}
              onChange={(e) => {
                setName(e.currentTarget.value);
                setError("");
              }}
              error={error}
              required
            />
            <NativeSelect
              label="Категория"
              value={category}
              onChange={(e) => setCategory(e.currentTarget.value)}
              data={[
                { value: "", label: "Не определено" },
                ...categories
                  .filter((c) => !c.isSystem)
                  .map((c) => ({ value: String(c.id), label: c.name })),
              ]}
            />
            <Group justify="flex-end">
              <Button variant="default" onClick={close}>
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
        stackId="domain-discard"
        opened={confirm}
        onClose={() => setConfirm(false)}
        title="Несохранённые изменения"
      >
        <Text>Выйти без сохранения изменений?</Text>
        <Group justify="flex-end">
          <Button onClick={() => setConfirm(false)} variant="default">
            Остаться
          </Button>
          <Button onClick={onClose}>Выйти</Button>
        </Group>
      </Modal>
    </Modal.Stack>
  );
}
