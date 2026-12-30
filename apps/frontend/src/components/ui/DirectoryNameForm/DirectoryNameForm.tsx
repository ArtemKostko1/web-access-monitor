import { useState } from 'react';
import { TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { getApiErrorStatus } from '../../../api/api-error';
import { DirectoryModalForm } from '../DirectoryModalForm/DirectoryModalForm';

export interface DirectoryNameFormMessages {
  title: string;
  successMessage: string;
  conflictMessage: string;
  failureMessage: string;
}

/** Edits a directory name using a shared modal form shell, preserving it on failure and confirming dismissal of changes. */
export function DirectoryNameForm({
  initialName,
  messages,
  save,
  onClose,
}: {
  initialName: string;
  messages: DirectoryNameFormMessages;
  save: (name: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState('');
  const submit = async () => {
    if (!name.trim()) {
      setError('Обязательное поле');
      return;
    }
    try {
      await save(name);
      onClose();
      notifications.show({ message: messages.successMessage, color: 'green' });
    } catch (failure) {
      const message =
        getApiErrorStatus(failure) === 409
          ? messages.conflictMessage
          : messages.failureMessage;
      setError(message);
      notifications.show({ message, color: 'red' });
    }
  };
  return (
    <DirectoryModalForm
      title={messages.title}
      isDirty={name !== initialName}
      onClose={onClose}
      onSubmit={submit}
    >
      <TextInput
        label="Название"
        value={name}
        onChange={(event) => {
          setName(event.currentTarget.value);
          setError('');
        }}
        error={error}
      />
    </DirectoryModalForm>
  );
}
