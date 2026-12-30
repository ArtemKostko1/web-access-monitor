import { paths } from './paths';

export const navigation = [
  { label: 'Сотрудники', path: paths.employees },
  { label: 'Подразделения', path: paths.departments },
  { label: 'Категории ресурсов', path: paths.categories },
  { label: 'Домены', path: paths.domains },
] as const;
