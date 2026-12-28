import { useEffect, useRef, useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AppRouter } from '../routes/AppRouter';
import { SERVER_UNAVAILABLE } from '../api/base-api';
import {
  useRefreshMutation,
  useActivityMutation,
  useLogoutMutation,
} from '../api/auth-api';

import {
  announceLogout,
  listenForLogout,
  sessionId,
  withSessionLock,
} from '../utils/session-coordination';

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

export default function App({
  reload = () => window.location.reload(),
}: { reload?: () => void } = {}) {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [checking, setChecking] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [inactive, setInactive] = useState(false);
  const [refresh] = useRefreshMutation();
  const [activity] = useActivityMutation();
  const [logout, { isLoading: loggingOut }] = useLogoutMutation();
  const currentSession = useRef<string | null>(null);
  const generation = useRef(0);
  useEffect(() => {
    const handleUnavailable = () => setUnavailable(true);
    window.addEventListener(SERVER_UNAVAILABLE, handleUnavailable);
    return () =>
      window.removeEventListener(SERVER_UNAVAILABLE, handleUnavailable);
  }, []);
  useEffect(
    () =>
      listenForLogout((id) => {
        if (currentSession.current !== id) return;
        generation.current++;
        currentSession.current = null;
        setAccessToken(null);
        setInactive(false);
        setUnavailable(false);
        setChecking(false);
      }),
    [],
  );
  const pending = useRef<Promise<{
    accessToken: string;
    mustChangePassword: boolean;
  }> | null>(null);

  useEffect(() => {
    let active = true;
    const currentGeneration = generation.current;
    pending.current ??= withSessionLock(() => refresh().unwrap());
    void pending.current
      .then(
        (result) => {
          if (active && generation.current === currentGeneration) {
            currentSession.current = sessionId(result.accessToken);
            setAccessToken(result.accessToken);
            setMustChangePassword(result.mustChangePassword);
          }
        },
        (error: unknown) => {
          if (
            active &&
            generation.current === currentGeneration &&
            isInactive(error)
          )
            setInactive(true);
          if (
            active &&
            generation.current === currentGeneration &&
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
      const currentGeneration = generation.current;
      const hadActivity = dirty;
      dirty = false;
      const request = withSessionLock(() =>
        hadActivity ? activity().unwrap() : refresh().unwrap(),
      );
      void request
        .then(
          (result) => {
            if (
              generation.current === currentGeneration &&
              result &&
              'accessToken' in result
            ) {
              currentSession.current = sessionId(result.accessToken);
              setAccessToken(result.accessToken);
              setMustChangePassword(result.mustChangePassword);
            }
          },
          (error: unknown) => {
            if (generation.current !== currentGeneration) return;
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

  const handleLogout = () => {
    const id = currentSession.current;
    const currentGeneration = generation.current;
    const finish = () => {
      if (generation.current !== currentGeneration) return;
      generation.current++;
      currentSession.current = null;
      setAccessToken(null);
      setInactive(false);
      if (id !== null) announceLogout(id);
    };
    void withSessionLock(() => logout().unwrap()).then(
      finish,
      (error: unknown) => {
        if (generation.current !== currentGeneration) return;
        if (
          typeof error === 'object' &&
          error !== null &&
          'status' in error &&
          error.status === 401
        )
          finish();
        else setUnavailable(true);
      },
    );
  };

  return (
    <BrowserRouter>
      <AppRouter
        checking={checking}
        authenticated={authenticated}
        accessToken={accessToken}
        mustChangePassword={mustChangePassword}
        onPasswordChanged={() => {
          generation.current++;
          if (currentSession.current) announceLogout(currentSession.current);
          currentSession.current = null;
          setAccessToken(null);
          setMustChangePassword(false);
        }}
        unavailable={unavailable}
        inactive={inactive}
        loggingOut={loggingOut}
        onLogout={handleLogout}
        onRetry={reload}
        onHome={() => window.location.assign('/')}
        onLogin={(token, required) => {
          generation.current++;
          currentSession.current = sessionId(token);
          setInactive(false);
          setAccessToken(token);
          setMustChangePassword(required);
        }}
      />
    </BrowserRouter>
  );
}
