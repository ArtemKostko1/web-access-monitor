import { LoginForm } from '../../components/LoginForm/LoginForm';

export function LoginPage({
  onLogin,
}: {
  onLogin: (accessToken: string) => void;
}) {
  return <LoginForm onLogin={onLogin} />;
}
