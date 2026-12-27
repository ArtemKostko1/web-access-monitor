import { useEffect, useRef, useState } from 'react';
import { Button, Stack, Text, Title } from '@mantine/core';
import { LoginPage } from '../pages/LoginPage/LoginPage';
import { useRefreshMutation, useActivityMutation } from '../api/auth-api';

async function withSessionLock<T>(request: () => Promise<T>): Promise<T> {
  if (!navigator.locks) return request();
  return await navigator.locks.request('web-access-monitor:refresh', request);
}

function isInactive(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'data' in error &&
    typeof error.data === 'object' &&
    error.data !== null &&
    'code' in error.data &&
    error.data.code === 'SESSION_INACTIVE'
  );
}

export default function App() {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [inactive, setInactive] = useState(false);
  const [refresh] = useRefreshMutation();
  const [activity] = useActivityMutation();
  const pending = useRef<Promise<{ accessToken: string }> | null>(null);

  useEffect(() => {
    let active = true;
    pending.current ??= withSessionLock(() => refresh().unwrap());
    void pending.current
      .then(
        (result) => {
          if (active) setAccessToken(result.accessToken);
        },
        (error: unknown) => {
          if (active && isInactive(error)) setInactive(true);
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

  const authenticated = Boolean(accessToken);
  useEffect(() => {
    if (!authenticated) return;
    let dirty = false;
    let busy = false;
    const mark = () => {
      dirty = true;
    };
    const events = ['click', 'keydown', 'scroll'];
    events.forEach((name) =>
      window.addEventListener(name, mark, { capture: true, passive: true }),
    );
    const timer = window.setInterval(() => {
      if (busy) return;
      busy = true;
      const hadActivity = dirty;
      dirty = false;
      const request = withSessionLock(() =>
        hadActivity ? activity().unwrap() : refresh().unwrap(),
      );
      void request
        .then(
          (result) => {
            if (result && 'accessToken' in result)
              setAccessToken(result.accessToken);
          },
          (error: unknown) => {
            if (
              typeof error === 'object' &&
              error !== null &&
              'status' in error &&
              error.status === 401
            ) {
              setInactive(isInactive(error));
              setAccessToken(null);
            } else {
              setUnavailable(true);
            }
          },
        )
        .finally(() => {
          busy = false;
        });
    }, 30000);
    return () => {
      window.clearInterval(timer);
      events.forEach((name) => window.removeEventListener(name, mark, true));
    };
  }, [authenticated, activity, refresh]);

  if (checking) return null;

  if (unavailable)
    return (
      <Stack>
        <Text>Не удалось связаться с сервером</Text>
        <Button onClick={() => window.location.reload()}>Повторить</Button>
      </Stack>
    );

  if (accessToken) return <Title order={1}>Главная</Title>;

  return (
    <>
      <LoginPage
        onLogin={(token) => {
          setInactive(false);
          setAccessToken(token);
        }}
      />
      {inactive && (
        <Text role="status">
          Сеанс завершён из-за неактивности. Войдите снова
        </Text>
      )}
    </>
  );
}
