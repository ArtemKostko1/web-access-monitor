import { useState } from 'react';
import { Title } from '@mantine/core';
import { LoginPage } from '../pages/LoginPage/LoginPage';

export default function App() {
  const [accessToken, setAccessToken] = useState<string | null>(null);

  if (accessToken) return <Title order={1}>Главная</Title>;

  return <LoginPage onLogin={setAccessToken} />;
}
