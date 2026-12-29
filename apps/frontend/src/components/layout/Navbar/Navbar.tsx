import { Drawer } from '@mantine/core';
import { NavLink } from 'react-router-dom';
import { navigation } from '../../../routes/navigation';
import { paths } from '../../../routes/paths';
import styles from './Navbar.module.css';

function NavigationLinks({
  onNavigate,
  showEmployees,
}: {
  onNavigate?: () => void;
  showEmployees: boolean;
}) {
  return (
    <nav aria-label="Основная навигация">
      {navigation
        .filter(
          (item) =>
            showEmployees ||
            (item.path !== paths.employees && item.path !== paths.departments),
        )
        .map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end
            onClick={onNavigate}
            className={({ isActive }) =>
              isActive ? `${styles.link} ${styles.active}` : styles.link
            }
          >
            {item.label}
          </NavLink>
        ))}
    </nav>
  );
}
/** Renders desktop and mobile navigation. */
export function Navbar({
  opened,
  onClose,
  showEmployees,
}: {
  opened: boolean;
  onClose: () => void;
  showEmployees: boolean;
}) {
  return (
    <>
      <aside className={styles.desktop}>
        <NavigationLinks showEmployees={showEmployees} />
      </aside>
      <Drawer opened={opened} onClose={onClose} title="Навигация" size="xs">
        <NavigationLinks onNavigate={onClose} showEmployees={showEmployees} />
      </Drawer>
    </>
  );
}
