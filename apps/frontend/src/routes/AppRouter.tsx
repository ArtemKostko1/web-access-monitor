import { DomainsPage } from '../pages/DomainsPage/DomainsPage';
import { useState } from 'react';
import { sessionId } from '../utils/session-coordination';
import { skipToken } from '@reduxjs/toolkit/query';
import { useCurrentAccountQuery } from '../api/auth-api';
import { Center, Loader, Stack, Text } from '@mantine/core';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout/AppLayout';
import { LoginPage } from '../pages/LoginPage/LoginPage';
import { ServerErrorPage } from '../pages/ServerErrorPage/ServerErrorPage';
import { NotFoundPage } from '../pages/NotFoundPage/NotFoundPage';
import { RequireAuth } from './guards/RequireAuth';
import { ChangePasswordPage } from '../pages/ChangePasswordPage/ChangePasswordPage';
import { CategoriesPage } from '../pages/CategoriesPage/CategoriesPage';
import { DepartmentsPage } from '../pages/DepartmentsPage/DepartmentsPage';
import { EmployeesPage } from '../pages/EmployeesPage/EmployeesPage';
import { paths } from './paths';
import { canAccessPath, canViewDirectories } from './navigation';
import type { Role } from '../types/role';

interface AppRouterProps {
  checking: boolean;
  authenticated: boolean;
  accessToken: string | null;
  mustChangePassword: boolean;
  onPasswordChanged: () => void;
  unavailable: boolean;
  inactive: boolean;
  loggingOut: boolean;
  onLogin: (token: string, mustChangePassword: boolean) => void;
  onLogout: () => void;
  onRetry: () => void;
  onHome: () => void;
}

/** Routes visitors according to session and server state. */
export function AppRouter({
  checking,
  authenticated,
  accessToken,
  mustChangePassword,
  onPasswordChanged,
  unavailable,
  inactive,
  loggingOut,
  onLogin,
  onLogout,
  onRetry,
  onHome,
}: AppRouterProps) {
  const location = useLocation();
  const account = useCurrentAccountQuery(
    accessToken && !mustChangePassword ? accessToken : skipToken,
  );
  // Keep the current page mounted while a renewed token from the same session is checked.
  const identity = accessToken ? sessionId(accessToken) || accessToken : null;
  const [lastAccount, setLastAccount] = useState<{
    identity: string;
    role: Role;
  } | null>(null);
  const role =
    account.currentData?.role ??
    (identity && lastAccount?.identity === identity
      ? lastAccount.role
      : undefined);
  if (
    identity &&
    account.currentData &&
    (lastAccount?.identity !== identity ||
      lastAccount.role !== account.currentData.role)
  ) {
    setLastAccount({ identity, role: account.currentData.role });
  }
  const showDirectories = canViewDirectories(role);
  const roleStatus =
    !role && (account.isLoading || account.isFetching) ? (
      <Center>
        <Loader aria-label="Проверка роли" />
      </Center>
    ) : account.isError ? (
      <Text role="alert">Не удалось проверить права доступа</Text>
    ) : null;
  if (checking)
    return (
      <Center mih="100dvh">
        <Loader aria-label="Проверка сессии" />
      </Center>
    );
  if (unavailable && location.pathname !== paths.serverError)
    return <Navigate to={paths.serverError} replace />;
  if (!unavailable && location.pathname === paths.serverError)
    return <Navigate to={authenticated ? paths.root : paths.login} replace />;
  if (
    !unavailable &&
    authenticated &&
    mustChangePassword &&
    location.pathname !== paths.changePassword
  )
    return <Navigate to={paths.changePassword} replace />;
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
            <Navigate to={paths.root} replace />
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
          element={
            <AppLayout
              onLogout={onLogout}
              loggingOut={loggingOut}
              showNavigation={!mustChangePassword}
              role={role}
            />
          }
        >
          <Route
            path={paths.changePassword}
            element={
              mustChangePassword && accessToken ? (
                <ChangePasswordPage
                  accessToken={accessToken}
                  onSuccess={onPasswordChanged}
                />
              ) : (
                <Navigate to={paths.root} replace />
              )
            }
          />
          <Route
            index
            element={
              roleStatus ??
              (showDirectories ? (
                <Navigate to={paths.employees} replace />
              ) : (
                <Text component="h1">Нет доступных разделов</Text>
              ))
            }
          />
          <Route
            path={paths.departments}
            element={
              roleStatus ??
              (canAccessPath(paths.departments, role) && accessToken ? (
                <DepartmentsPage accessToken={accessToken} role={role} />
              ) : (
                <Navigate to={paths.root} replace />
              ))
            }
          />
          <Route
            path={paths.categories}
            element={
              roleStatus ??
              (canAccessPath(paths.categories, role) && accessToken ? (
                <CategoriesPage accessToken={accessToken} role={role} />
              ) : (
                <Navigate to={paths.root} replace />
              ))
            }
          />
          <Route
            path={paths.domains}
            element={
              roleStatus ??
              (canAccessPath(paths.domains, role) && accessToken ? (
                <DomainsPage accessToken={accessToken} role={role} />
              ) : (
                <Navigate to={paths.root} replace />
              ))
            }
          />
          <Route
            path={paths.employees}
            element={
              roleStatus ??
              (canAccessPath(paths.employees, role) && accessToken ? (
                <EmployeesPage accessToken={accessToken} role={role} />
              ) : (
                <Navigate to={paths.root} replace />
              ))
            }
          />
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
