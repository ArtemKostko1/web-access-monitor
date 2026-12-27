import { Drawer } from '@mantine/core';
import { NavLink } from 'react-router-dom';
import { navigation } from '../../../routes/navigation';
import styles from './Navbar.module.css';

function NavigationLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Основная навигация">
      {navigation.map((item) => (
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
}: {
  opened: boolean;
  onClose: () => void;
}) {
  return (
    <>
      <aside className={styles.desktop}>
        <NavigationLinks />
      </aside>
      <Drawer opened={opened} onClose={onClose} title="Навигация" size="xs">
        <NavigationLinks onNavigate={onClose} />
      </Drawer>
    </>
  );
}
