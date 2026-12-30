import { Button, Group, Text } from '@mantine/core';
import { ColorSchemeToggle } from '../ColorSchemeToggle/ColorSchemeToggle';
import styles from './Header.module.css';

/** Displays application actions and the mobile menu toggle. */
export function Header({
  onToggle,
  onLogout,
  loggingOut,
  showNavigation,
}: {
  onToggle: () => void;
  onLogout: () => void;
  loggingOut: boolean;
  showNavigation: boolean;
}) {
  return (
    <header className={styles.header}>
      <Group justify="space-between" wrap="nowrap">
        <Group wrap="nowrap">
          {showNavigation && (
            <Button
              className={styles.menu}
              variant="subtle"
              onClick={onToggle}
              aria-label="Открыть меню"
            >
              ☰
            </Button>
          )}
          <Text fw={700}>Web Access Monitor</Text>
        </Group>
        <Group gap="xs" wrap="nowrap">
          <ColorSchemeToggle />
          <Button variant="subtle" loading={loggingOut} onClick={onLogout}>
            Выйти
          </Button>
        </Group>
      </Group>
    </header>
  );
}
