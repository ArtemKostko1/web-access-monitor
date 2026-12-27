import { useEffect, useRef, useState } from 'react';
import { Button, Stack, Text, Title } from '@mantine/core';
import { LoginPage } from '../pages/LoginPage/LoginPage';
import { useRefreshMutation } from '../api/auth-api';

export default function App() {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [refresh] = useRefreshMutation();
  const pending = useRef<Promise<{ accessToken: string }> | null>(null);

  useEffect(() => {
    let active = true;
    pending.current ??= refresh().unwrap();
    void pending.current
      .then(
        (result) => {
          if (active) setAccessToken(result.accessToken);
        },
        (error: unknown) => {
          if (
            active &&
            !(
              typeof error === 'object' &&
              error !== null &&
              'status' in error &&
              error.status === 401
            )
          ) {
            setUnavailable(true);
          }
        },
      )
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [refresh]);

  if (checking) return null;

  if (unavailable)
    return (
      <Stack>
        <Text>Не удалось связаться с сервером</Text>
        <Button onClick={() => window.location.reload()}>Повторить</Button>
      </Stack>
    );

  if (accessToken) return <Title order={1}>Главная</Title>;

  return <LoginPage onLogin={setAccessToken} />;
}
