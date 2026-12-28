import { LoginForm } from '../../components/LoginForm/LoginForm';

export function LoginPage({
  onLogin,
}: {
  onLogin: (accessToken: string, mustChangePassword: boolean) => void;
}) {
  return <LoginForm onLogin={onLogin} />;
}
