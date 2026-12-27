import type { ReactNode } from 'react';
import styles from './MainContent.module.css';

/** Provides the main landmark for routed content. */
export function MainContent({ children }: { children: ReactNode }) {
  return <main className={styles.main}>{children}</main>;
}
