import { paths } from './paths';

export const navigation = [
  { label: 'Сотрудники', path: paths.employees },
  { label: 'Подразделения', path: paths.departments },
  { label: 'Категории ресурсов', path: paths.categories },
  { label: 'Домены', path: paths.domains },
] as const;

const directoryPaths: ReadonlySet<string> = new Set(
  navigation.map((item) => item.path),
);

/** Returns true for roles allowed to open employee and directory sections (ADMIN and ANALYST). */
export function canViewDirectories(role?: string): boolean {
  return role === 'ADMIN' || role === 'ANALYST';
}

/** Single access rule shared by route guards and navbar items: directory paths require canViewDirectories. */
export function canAccessPath(path: string, role?: string): boolean {
  return directoryPaths.has(path) ? canViewDirectories(role) : true;
}
