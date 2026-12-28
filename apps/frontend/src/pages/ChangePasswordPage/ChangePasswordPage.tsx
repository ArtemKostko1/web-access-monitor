import { useState } from 'react';
import {
  Button,
  Paper,
  PasswordInput,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { CenteredContent } from '../../components/layout/CenteredContent/CenteredContent';
import { useChangePasswordMutation } from '../../api/auth-api';
import { withSessionLock } from '../../utils/session-coordination';

export function ChangePasswordPage({
  accessToken,
  onSuccess,
}: {
  accessToken: string;
  onSuccess: () => void;
}) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [changePassword, { isLoading }] = useChangePasswordMutation();
  const submit = async () => {
    if (!/^[A-Za-z0-9]{8,72}$/.test(password)) {
      setError('Пароль должен содержать от 8 до 72 латинских букв или цифр');
      return;
    }
    try {
      await withSessionLock(() =>
        changePassword({ password, accessToken }).unwrap(),
      );
      onSuccess();
    } catch (error) {
      const unchanged =
        typeof error === 'object' &&
        error !== null &&
        'data' in error &&
        typeof error.data === 'object' &&
        error.data !== null &&
        'code' in error.data &&
        error.data.code === 'PASSWORD_UNCHANGED';
      setError(
        unchanged
          ? 'Новый пароль должен отличаться от временного'
          : 'Не удалось сменить пароль. Попробуйте ещё раз или войдите снова',
      );
    }
  };
  return (
    <CenteredContent>
      <Paper withBorder p="xl" w="100%" maw={400}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          noValidate
        >
          <Stack>
            <Title order={1}>Смена временного пароля</Title>
            <PasswordInput
              label="Новый пароль"
              value={password}
              onChange={(event) => {
                setPassword(event.currentTarget.value);
                setError('');
              }}
              maxLength={72}
            />
            {error && (
              <Text role="alert" c="red">
                {error}
              </Text>
            )}
            <Button type="submit" loading={isLoading}>
              Сменить пароль
            </Button>
          </Stack>
        </form>
      </Paper>
    </CenteredContent>
  );
}
