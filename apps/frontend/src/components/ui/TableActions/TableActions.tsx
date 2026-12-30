import { ActionIcon, Group } from '@mantine/core';

/** Renders edit, block/unblock and delete action buttons for a table row; each button is shown only when its handler prop is provided. */
export function TableActions({
  onEdit,
  onDelete,
  onToggleBlock,
  blocked = false,
  blockDisabled = false,
}: {
  onEdit?: () => void;
  onDelete?: () => void;
  onToggleBlock?: () => void;
  blocked?: boolean;
  blockDisabled?: boolean;
}) {
  return (
    <Group gap={4} justify="center" wrap="nowrap">
      {onEdit && (
        <ActionIcon
          variant="subtle"
          aria-label="Изменить"
          title="Изменить"
          onClick={onEdit}
        >
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
          </svg>
        </ActionIcon>
      )}
      {onToggleBlock && (
        <ActionIcon
          variant="subtle"
          aria-label={blocked ? 'Разблокировать' : 'Заблокировать'}
          title={blocked ? 'Разблокировать' : 'Заблокировать'}
          disabled={blockDisabled}
          onClick={onToggleBlock}
        >
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="4" y="11" width="16" height="10" rx="2" />
            {blocked ? (
              <path d="M8 11V7a4 4 0 0 1 7.5-2" />
            ) : (
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            )}
          </svg>
        </ActionIcon>
      )}
      {onDelete && (
        <ActionIcon
          variant="subtle"
          color="red"
          style={{ color: 'var(--mantine-color-red-6)' }}
          aria-label="Удалить"
          title="Удалить"
          onClick={onDelete}
        >
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 6h18" />
            <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
            <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
            <path d="M10 11v6" />
            <path d="M14 11v6" />
          </svg>
        </ActionIcon>
      )}
    </Group>
  );
}
