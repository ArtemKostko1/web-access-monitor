import { Button, Center, Group, Stack, Text } from '@mantine/core';

/** Displays recovery actions for an unavailable server. */
export function ServerErrorPage({
  onRetry,
  onHome,
}: {
  onRetry: () => void;
  onHome: () => void;
}) {
  return (
    <Center component="main" mih="100dvh" w="100%" p="md">
      <Stack align="center">
        <Text>Не удалось связаться с сервером</Text>
        <Group>
          <Button onClick={onRetry}>Повторить</Button>
          <Button variant="default" onClick={onHome}>
            К доступным разделам
          </Button>
        </Group>
      </Stack>
    </Center>
  );
}
