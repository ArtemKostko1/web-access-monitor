import { useState } from 'react';
import {
  Button,
  Center,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { yupResolver } from '@hookform/resolvers/yup';
import { useForm } from 'react-hook-form';
import * as yup from 'yup';
import { useLoginMutation } from '../../api/auth-api';
import { withSessionLock } from '../../utils/session-coordination';
import './LoginForm.css';

const schema = yup.object({
  username: yup.string().trim().required('Обязательное поле'),
  password: yup.string().trim().required('Обязательное поле'),
});
type Credentials = yup.InferType<typeof schema>;

export function LoginForm({
  onLogin,
}: {
  onLogin: (accessToken: string, mustChangePassword: boolean) => void;
}) {
  const [message, setMessage] = useState('');
  const [login, { isLoading, reset }] = useLoginMutation();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Credentials>({
    resolver: yupResolver(schema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: { username: '', password: '' },
  });

  const submit = async (values: Credentials) => {
    setMessage('');
    if (new TextEncoder().encode(values.password).length > 72) {
      setMessage('Неверные данные пользователя');
      return;
    }
    try {
      const tokens = await withSessionLock(() => login(values).unwrap());
      onLogin(tokens.accessToken, tokens.mustChangePassword);
    } catch (error) {
      const isBlocked =
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        error.status === 403 &&
        'data' in error &&
        typeof error.data === 'object' &&
        error.data !== null &&
        'code' in error.data &&
        error.data.code === 'ACCOUNT_BLOCKED';
      setMessage(
        isBlocked
          ? 'Учётная запись заблокирована'
          : typeof error === 'object' &&
              error !== null &&
              'status' in error &&
              (error.status === 401 || error.status === 400)
            ? 'Неверные данные пользователя'
            : 'Не удалось связаться с сервером. Попробуйте ещё раз',
      );
    } finally {
      reset();
    }
  };

  return (
    <Center component="main" mih="100vh" px="md" className="login-page">
      <Paper withBorder p="xl" w="100%" maw={400}>
        <form
          onSubmit={(event) => {
            setMessage('');
            void handleSubmit(submit)(event);
          }}
          onChange={() => setMessage('')}
          noValidate
        >
          <Stack>
            <Title order={1}>Вход</Title>
            <TextInput
              label="Имя пользователя"
              maxLength={64}
              error={errors.username?.message}
              {...register('username')}
            />
            <PasswordInput
              label="Пароль"
              maxLength={72}
              error={errors.password?.message}
              visibilityToggleButtonProps={{
                'aria-label': 'Показать или скрыть пароль',
              }}
              {...register('password')}
            />
            <Button type="submit" loading={isLoading}>
              Войти
            </Button>
            {message && (
              <Text role="alert" c="red">
                {message}
              </Text>
            )}
          </Stack>
        </form>
      </Paper>
    </Center>
  );
}
