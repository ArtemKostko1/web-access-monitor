import { useState } from 'react';
import { Button, Group, Modal, Stack, Text, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';

interface DirectoryNameFormProps {
  initialName: string;
  title: string;
  successMessage: string;
  conflictMessage: string;
  failureMessage: string;
  save: (name: string) => Promise<unknown>;
  onClose: () => void;
}

/** Edits a directory name, preserving it on failure and confirming dismissal of changes. */
export function DirectoryNameForm({
  initialName,
  title,
  successMessage,
  conflictMessage,
  failureMessage,
  save,
  onClose,
}: DirectoryNameFormProps) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const close = () => {
    if (!loading) {
      if (name !== initialName) setConfirm(true);
      else onClose();
    }
  };
  const submit = async () => {
    if (!name.trim()) {
      setError('Обязательное поле');
      return;
    }
    setLoading(true);
    try {
      await save(name);
      onClose();
      notifications.show({ message: successMessage, color: 'green' });
    } catch (failure) {
      const conflict =
        typeof failure === 'object' &&
        failure !== null &&
        'status' in failure &&
        failure.status === 409;
      const message = conflict ? conflictMessage : failureMessage;
      setError(message);
      notifications.show({ message, color: 'red' });
    } finally {
      setLoading(false);
    }
  };
  return (
    <Modal.Stack>
      <Modal
        stackId="directory-form"
        opened
        onClose={close}
        title={title}
        centered
        closeOnClickOutside={!loading}
        closeOnEscape={!loading}
        withCloseButton={!loading}
        closeButtonProps={{ 'aria-label': 'Закрыть' }}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Stack>
            <TextInput
              label="Название"
              value={name}
              onChange={(event) => {
                setName(event.currentTarget.value);
                setError('');
              }}
              error={error}
            />
            <Group justify="flex-end">
              <Button variant="default" onClick={close} disabled={loading}>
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
        stackId="discard-confirmation"
        opened={confirm}
        onClose={() => setConfirm(false)}
        title="Несохранённые изменения"
        centered
      >
        <Text>Выйти без сохранения изменений?</Text>
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setConfirm(false)}>
            Остаться
          </Button>
          <Button onClick={onClose}>Выйти</Button>
        </Group>
      </Modal>
    </Modal.Stack>
  );
}
