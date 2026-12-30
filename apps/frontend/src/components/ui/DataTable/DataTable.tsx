import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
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
/** Renders configured columns and stable record keys, forwarding header content, sorting, actions and footer controls to the caller; a changed scrollResetKey resets vertical scrolling, showEmptyState controls the empty message, and visibleRows sets the target page-size row count for CSS row sizing. Optional rowClassName assigns a row class per record (for example to highlight blocked rows). Row selection is toggled by clicking a row and cleared with Escape when no dialog is open. */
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
  showEmptyState = true,
  visibleRows,
  rowClassName,
}: {
  title: string;
  columns: TableColumn<T>[];
  records: T[];
  recordKey: (record: T) => string | number;
  headerAction?: ReactNode;
  tools?: ReactNode;
  actions?: (record: T) => ReactNode;
  footer?: ReactNode;
  rowClassName?: (record: T) => string | undefined;
  scrollResetKey?: string;
  showEmptyState?: boolean;
  visibleRows?: number;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [selectedKey, setSelectedKey] = useState<string | number | null>(null);
  useEffect(() => {
    if (scrollResetKey !== undefined && scrollRef.current)
      scrollRef.current.scrollTop = 0;
  }, [scrollResetKey]);
  useEffect(() => {
    if (selectedKey === null) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !document.querySelector('[role="dialog"]')
      )
        setSelectedKey(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedKey]);
  return (
    <section className={styles.container} aria-label={title}>
      <header className={styles.header}>
        <h1>{title}</h1>
        {headerAction}
      </header>
      {tools && <div className={styles.tools}>{tools}</div>}
      <div
        className={styles.scroll}
        ref={scrollRef}
        style={
          visibleRows === undefined
            ? undefined
            : ({ '--visible-rows': visibleRows } as CSSProperties)
        }
      >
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
              <tr
                key={recordKey(record)}
                className={rowClassName?.(record)}
                aria-selected={selectedKey === recordKey(record)}
                onClick={(event) => {
                  if (
                    event.target instanceof Element &&
                    event.target.closest('button, a, input, select, textarea')
                  )
                    return;
                  const key = recordKey(record);
                  setSelectedKey((current) => (current === key ? null : key));
                }}
              >
                {columns.map((column) => (
                  <td key={column.key}>{column.render(record)}</td>
                ))}
                {actions && <td>{actions(record)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {showEmptyState && records.length === 0 && (
          <div className={styles.empty} role="status">
            <svg
              className={styles.emptyIcon}
              viewBox="8 8 48 48"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M13 25 20 12h24l7 13v23a4 4 0 0 1-4 4H17a4 4 0 0 1-4-4V25Z" />
              <path d="M13 31h12a7 7 0 0 0 14 0h12" />
            </svg>
            <span>Данные отсутствуют</span>
          </div>
        )}
      </div>
      {footer && <footer className={styles.footer}>{footer}</footer>}
    </section>
  );
}
