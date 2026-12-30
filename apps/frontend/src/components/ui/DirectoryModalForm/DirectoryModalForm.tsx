import { useState, type FormEvent, type ReactNode } from 'react';
import { Button, Group, Modal, Stack } from '@mantine/core';
import { useConfirmDiscard } from '../../../hooks/useConfirmDiscard';
import { DiscardChangesModal } from '../DiscardChangesModal/DiscardChangesModal';

/** Shared modal form shell for directory and employee editors: handles submit loading, close guards while saving, and discard confirmation for dirty state. */
export function DirectoryModalForm({
  title,
  isDirty,
  onClose,
  onSubmit,
  children,
  stackId = 'directory-form',
  discardStackId = 'discard-confirmation',
  submitLabel = 'Сохранить',
  noValidate = false,
}: {
  title: string;
  isDirty: boolean;
  onClose: () => void;
  onSubmit: () => Promise<void>;
  children: ReactNode;
  stackId?: string;
  discardStackId?: string;
  submitLabel?: string;
  noValidate?: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const { confirmDiscard, requestClose, stay, discard } = useConfirmDiscard(
    isDirty,
    loading,
    onClose,
  );
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    try {
      await onSubmit();
    } finally {
      setLoading(false);
    }
  };
  return (
    <Modal.Stack>
      <Modal
        stackId={stackId}
        opened
        onClose={requestClose}
        title={title}
        centered
        closeOnClickOutside={!loading}
        closeOnEscape={!loading}
        withCloseButton={!loading}
        closeButtonProps={{ 'aria-label': 'Закрыть' }}
      >
        <form noValidate={noValidate} onSubmit={(event) => void submit(event)}>
          <Stack>
            {children}
            <Group justify="flex-end">
              <Button
                variant="default"
                onClick={requestClose}
                disabled={loading}
              >
                Отмена
              </Button>
              <Button type="submit" loading={loading}>
                {submitLabel}
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
      <DiscardChangesModal
        stackId={discardStackId}
        opened={confirmDiscard}
        onStay={stay}
        onDiscard={discard}
      />
    </Modal.Stack>
  );
}
