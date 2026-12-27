import { Navigate, Outlet } from 'react-router-dom';
import { paths } from '../paths';

/** Redirects visitors without a session to the login page. */
export function RequireAuth({ authenticated }: { authenticated: boolean }) {
  return authenticated ? <Outlet /> : <Navigate to={paths.login} replace />;
}
