import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Header } from '../Header/Header';
import { Navbar } from '../Navbar/Navbar';
import { MainContent } from '../MainContent/MainContent';
import styles from './AppLayout.module.css';

/** Renders the authenticated shell and route outlet. */
export function AppLayout({
  onLogout,
  loggingOut,
  showNavigation = true,
  role,
}: {
  onLogout: () => void;
  loggingOut: boolean;
  showNavigation?: boolean;
  role?: string;
}) {
  const [opened, setOpened] = useState(false);
  return (
    <div
      className={
        showNavigation
          ? styles.layout
          : `${styles.layout} ${styles.withoutNavigation}`
      }
    >
      <Header
        onToggle={() => setOpened(true)}
        onLogout={onLogout}
        loggingOut={loggingOut}
        showNavigation={showNavigation}
      />
      {showNavigation && (
        <Navbar
          opened={opened}
          onClose={() => setOpened(false)}
          role={role}
        />
      )}
      <MainContent>
        <Outlet />
      </MainContent>
    </div>
  );
}
