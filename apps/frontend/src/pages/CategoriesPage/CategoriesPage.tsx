import { useState } from 'react';
import { Button, Group, Modal, NativeSelect, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  useCategoriesQuery,
  useCreateCategoryMutation,
  useDeleteCategoryMutation,
  useUpdateCategoryMutation,
} from '../../api/categories-api';
import type { Category } from '../../types/category';
import { useDirectoryList } from '../../hooks/useDirectoryList';
import { useConfirmDiscard } from '../../hooks/useConfirmDiscard';
import { TableActions } from '../../components/ui/TableActions/TableActions';
import { DirectoryTable } from '../../components/ui/DirectoryTable/DirectoryTable';
import { DirectoryNameForm } from '../../components/ui/DirectoryNameForm/DirectoryNameForm';
import { DiscardChangesModal } from '../../components/ui/DiscardChangesModal/DiscardChangesModal';
import { useTableLoadError } from '../../hooks/useTableLoadError';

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
  const { confirmDiscard, requestClose, stay, discard } = useConfirmDiscard(
    Boolean(replacement),
    removing,
    () => setSelected(null),
  );
  const [editing, setEditing] = useState<Category | null | undefined>(
    undefined,
  );
  const list = useDirectoryList(categories.data ?? [], (item) => item.isSystem);
  return (
    <>
      <DirectoryTable
        title="Категории ресурсов"
        list={list}
        hasData={categories.data !== undefined}
        isLoading={categories.isLoading}
        isFetching={categories.isFetching}
        isError={categories.isError}
        headerAction={
          role === 'ADMIN' && (
            <Button onClick={() => setEditing(null)}>Добавить категорию</Button>
          )
        }
        actions={
          role === 'ADMIN'
            ? (item) =>
                !item.isSystem && (
                  <TableActions
                    onEdit={() => setEditing(item)}
                    onDelete={() => {
                      setReplacement('');
                      setSelected(item);
                    }}
                  />
                )
            : undefined
        }
      />
      <Modal.Stack>
        <Modal
          stackId="category-delete"
          opened={!!selected}
          onClose={requestClose}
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
            <Button
              variant="default"
              disabled={removing}
              onClick={requestClose}
            >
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
        <DiscardChangesModal
          stackId="category-discard"
          opened={confirmDiscard}
          onStay={stay}
          onDiscard={discard}
        />
      </Modal.Stack>
      {editing !== undefined && (
        <DirectoryNameForm
          initialName={editing?.name ?? ''}
          messages={{
            title: editing ? 'Изменить категорию' : 'Новая категория',
            successMessage: editing
              ? 'Категория изменена'
              : 'Категория создана',
            conflictMessage: 'Категория с таким названием уже существует',
            failureMessage: 'Не удалось сохранить категорию',
          }}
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
