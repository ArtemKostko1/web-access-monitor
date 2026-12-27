import type { ReactNode } from 'react';
import styles from './CenteredContent.module.css';

/** Centers short content in the available area. */
export function CenteredContent({ children }: { children: ReactNode }) {
  return <div className={styles.centered}>{children}</div>;
}
