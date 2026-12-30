import { useEffect, useRef, type ReactNode } from 'react';
import styles from './DataTable.module.css';

export interface TableColumn<T> {
  key: string;
  title: string;
  description?: string;
  type?: 'text' | 'date' | 'custom';
  render: (record: T) => ReactNode;
  onSort?: () => void;
  sortDirection?: 'asc' | 'desc';
}
/** Renders configured columns and stable record keys, forwarding header content, sorting, actions and footer controls to the caller; a changed scrollResetKey resets vertical scrolling. */
export function DataTable<T>({
  title,
  columns,
  records,
  recordKey,
  headerAction,
  tools,
  actions,
  footer,
  scrollResetKey,
}: {
  title: string;
  columns: TableColumn<T>[];
  records: T[];
  recordKey: (record: T) => string | number;
  headerAction?: ReactNode;
  tools?: ReactNode;
  actions?: (record: T) => ReactNode;
  footer?: ReactNode;
  scrollResetKey?: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scrollResetKey !== undefined && scrollRef.current)
      scrollRef.current.scrollTop = 0;
  }, [scrollResetKey]);
  return (
    <section className={styles.container} aria-label={title}>
      <header className={styles.header}>
        <h1>{title}</h1>
        {headerAction}
      </header>
      {tools && <div className={styles.tools}>{tools}</div>}
      <div className={styles.scroll} ref={scrollRef}>
        <table className={actions ? styles.withActions : undefined}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  title={column.description}
                  data-type={column.type ?? 'text'}
                  aria-sort={
                    column.sortDirection === 'asc'
                      ? 'ascending'
                      : column.sortDirection === 'desc'
                        ? 'descending'
                        : undefined
                  }
                >
                  {column.onSort ? (
                    <button type="button" onClick={column.onSort}>
                      {column.title}
                      {column.sortDirection === 'asc'
                        ? ' ↑'
                        : column.sortDirection === 'desc'
                          ? ' ↓'
                          : ''}
                    </button>
                  ) : (
                    column.title
                  )}
                </th>
              ))}
              {actions && <th>Действия</th>}
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr key={recordKey(record)}>
                {columns.map((column) => (
                  <td key={column.key}>{column.render(record)}</td>
                ))}
                {actions && <td>{actions(record)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer && <footer className={styles.footer}>{footer}</footer>}
    </section>
  );
}
