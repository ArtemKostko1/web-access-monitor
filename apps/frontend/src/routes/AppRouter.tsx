import { Center, Loader, Stack, Text } from '@mantine/core';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout/AppLayout';
import { LoginPage } from '../pages/LoginPage/LoginPage';
import { HomePage } from '../pages/HomePage/HomePage';
import { ServerErrorPage } from '../pages/ServerErrorPage/ServerErrorPage';
import { NotFoundPage } from '../pages/NotFoundPage/NotFoundPage';
import { RequireAuth } from './guards/RequireAuth';
import { paths } from './paths';

interface AppRouterProps {
  checking: boolean;
  authenticated: boolean;
  unavailable: boolean;
  inactive: boolean;
  loggingOut: boolean;
  onLogin: (token: string) => void;
  onLogout: () => void;
  onRetry: () => void;
  onHome: () => void;
}

/** Routes visitors according to session and server state. */
export function AppRouter({
  checking,
  authenticated,
  unavailable,
  inactive,
  loggingOut,
  onLogin,
  onLogout,
  onRetry,
  onHome,
}: AppRouterProps) {
  const location = useLocation();
  if (checking)
    return (
      <Center mih="100dvh">
        <Loader aria-label="Проверка сессии" />
      </Center>
    );
  if (unavailable && location.pathname !== paths.serverError)
    return <Navigate to={paths.serverError} replace />;
  if (!unavailable && location.pathname === paths.serverError)
    return <Navigate to={authenticated ? paths.home : paths.login} replace />;
  return (
    <Routes>
      <Route
        path={paths.serverError}
        element={<ServerErrorPage onRetry={onRetry} onHome={onHome} />}
      />
      <Route
        path={paths.login}
        element={
          authenticated ? (
            <Navigate to={paths.home} replace />
          ) : (
            <Stack gap={0}>
              <LoginPage onLogin={onLogin} />
              {inactive && (
                <Text role="status" ta="center">
                  Сеанс завершён из-за неактивности. Войдите снова
                </Text>
              )}
            </Stack>
          )
        }
      />
      <Route element={<RequireAuth authenticated={authenticated} />}>
        <Route
          element={<AppLayout onLogout={onLogout} loggingOut={loggingOut} />}
        >
          <Route index element={<HomePage />} />
        </Route>
      </Route>
      <Route
        path="*"
        element={
          authenticated ? (
            <NotFoundPage />
          ) : (
            <Navigate to={paths.login} replace />
          )
        }
      />
    </Routes>
  );
}
