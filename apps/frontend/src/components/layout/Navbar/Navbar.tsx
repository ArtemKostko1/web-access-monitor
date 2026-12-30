import { useState } from 'react';
import { Drawer } from '@mantine/core';
import { NavLink } from 'react-router-dom';
import { canAccessPath, navigation } from '../../../routes/navigation';
import styles from './Navbar.module.css';

function NavigationLinks({
  onNavigate,
  role,
}: {
  onNavigate?: () => void;
  role?: string;
}) {
  const [selectionRun, setSelectionRun] = useState(0);
  return (
    <nav aria-label="Основная навигация">
      {navigation
        .filter((item) => canAccessPath(item.path, role))
        .map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end
            onClick={() => {
              setSelectionRun((run) => run + 1);
              onNavigate?.();
            }}
            className={({ isActive }) =>
              isActive ? `${styles.link} ${styles.active}` : styles.link
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <>
                    <span
                      key={selectionRun}
                      data-testid="nav-selection-pulse"
                      aria-hidden="true"
                      className={styles.pulse}
                    />
                    <span
                      key={`bar-${selectionRun}`}
                      data-testid="nav-selection-indicator"
                      aria-hidden="true"
                      className={styles.indicator}
                    />
                  </>
                )}
                {item.label}
              </>
            )}
          </NavLink>
        ))}
    </nav>
  );
}
/** Renders desktop and mobile navigation for paths accessible to the account role. */
export function Navbar({
  opened,
  onClose,
  role,
}: {
  opened: boolean;
  onClose: () => void;
  role?: string;
}) {
  return (
    <>
      <aside className={styles.desktop}>
        <NavigationLinks role={role} />
      </aside>
      <Drawer
        opened={opened}
        onClose={onClose}
        title="Навигация"
        size="xs"
        styles={{ body: { padding: 0 } }}
      >
        <NavigationLinks onNavigate={onClose} role={role} />
      </Drawer>
    </>
  );
}
