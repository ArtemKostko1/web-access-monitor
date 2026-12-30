import { Button, Group, Modal, Stack, Text } from '@mantine/core';

/** Shared confirmation dialog shell for employee operations that blocks closing and buttons while `loading`. */
export function EmployeeConfirmModal({
  stackId,
  title,
  employeeLabel,
  description,
  confirmLabel,
  confirmColor,
  loading,
  serverError,
  onConfirm,
  onClose,
}: {
  stackId: string;
  title: string;
  employeeLabel: string;
  description: string;
  confirmLabel: string;
  confirmColor?: string;
  loading: boolean;
  serverError: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const requestClose = () => {
    if (!loading) onClose();
  };

  return (
    <Modal
      stackId={stackId}
      opened
      onClose={requestClose}
      title={title}
      centered
      closeOnEscape={!loading}
      closeOnClickOutside={!loading}
      withCloseButton={!loading}
      closeButtonProps={{ 'aria-label': 'Закрыть' }}
    >
      <Stack>
        <Text>{employeeLabel}</Text>
        <Text>{description}</Text>
        {serverError && (
          <Text role="alert" c="red">
            {serverError}
          </Text>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={requestClose} disabled={loading}>
            Отмена
          </Button>
          <Button
            color={confirmColor}
            loading={loading}
            disabled={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
