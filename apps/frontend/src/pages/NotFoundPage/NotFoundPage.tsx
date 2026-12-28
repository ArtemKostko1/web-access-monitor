import { Button, Center, Stack, Text, Title } from '@mantine/core';
import { Link } from 'react-router-dom';
import { paths } from '../../routes/paths';

/** Displays a full-screen unknown-route message. */
export function NotFoundPage() {
  return (
    <Center component="main" mih="100dvh" w="100%" p="md">
      <Stack align="center">
        <Title order={1}>Страница не найдена</Title>
        <Text>Проверьте адрес страницы</Text>
        <Button component={Link} to={paths.root}>
          К доступным разделам
        </Button>
      </Stack>
    </Center>
  );
}
