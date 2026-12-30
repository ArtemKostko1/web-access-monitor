import { Button, Group, Modal, Text } from '@mantine/core';

/** Asks the user to confirm leaving unsaved changes: `onStay` cancels dismissal, `onDiscard` proceeds. */
export function DiscardChangesModal({
  opened,
  onStay,
  onDiscard,
  stackId = 'discard-confirmation',
}: {
  opened: boolean;
  onStay: () => void;
  onDiscard: () => void;
  stackId?: string;
}) {
  return (
    <Modal
      stackId={stackId}
      opened={opened}
      onClose={onStay}
      title="Несохранённые изменения"
      centered
    >
      <Text>Выйти без сохранения изменений?</Text>
      <Group justify="flex-end" mt="md">
        <Button variant="default" onClick={onStay}>
          Остаться
        </Button>
        <Button onClick={onDiscard}>Выйти</Button>
      </Group>
    </Modal>
  );
}
