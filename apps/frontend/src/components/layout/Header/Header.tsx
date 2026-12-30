import { ActionIcon, Button, Group, Text, Tooltip } from '@mantine/core';
import { ColorSchemeToggle } from '../ColorSchemeToggle/ColorSchemeToggle';
import styles from './Header.module.css';

const iconProps = {
  'aria-hidden': true,
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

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
          <Tooltip label="Выйти">
            <ActionIcon
              variant="subtle"
              size="lg"
              aria-label="Выйти"
              loading={loggingOut}
              onClick={onLogout}
            >
              <svg {...iconProps}>
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <path d="m16 17 5-5-5-5" />
                <path d="M21 12H9" />
              </svg>
            </ActionIcon>
          </Tooltip>
        </Group>
      </Group>
    </header>
  );
}
