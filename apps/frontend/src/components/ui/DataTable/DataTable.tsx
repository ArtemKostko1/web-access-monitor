import type { ReactNode } from 'react';
import styles from './DataTable.module.css';

export interface TableColumn<T> {
  key: string;
  title: string;
  render: (record: T) => ReactNode;
  onSort?: () => void;
  sortDirection?: 'asc' | 'desc';
}
export function DataTable<T>({
  title,
  columns,
  records,
  recordKey,
  tools,
  actions,
  footer,
}: {
  title: string;
  columns: TableColumn<T>[];
  records: T[];
  recordKey: (record: T) => string | number;
  tools?: ReactNode;
  actions?: (record: T) => ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className={styles.container} aria-label={title}>
      <h1>{title}</h1>
      {tools}
      <div className={styles.scroll}>
        <table>
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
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
