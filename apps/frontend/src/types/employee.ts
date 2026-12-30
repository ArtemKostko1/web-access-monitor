import type { Role } from './role';

export type SortBy =
  'fullName' | 'username' | 'department' | 'role' | 'createdAt';

export interface Employee {
  id: number;
  fullName: string;
  username: string;
  departmentId: number;
  department: string;
  role: Role;
  roleTitle: string;
  blocked: boolean;
  createdAt: string;
}

export interface EmployeeQuery {
  page: number;
  pageSize: number;
  fullName?: string;
  username?: string;
  usernameExact?: string;
  departmentId?: number;
  role?: Role;
  blocked?: boolean;
  sortBy?: SortBy;
  order?: 'asc' | 'desc';
}

export interface EmployeesPageResult {
  items: Employee[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export interface CreateEmployee {
  fullName: string;
  username: string;
  departmentId: number;
  role: Role;
}

export type UpdateEmployee = Omit<CreateEmployee, 'username'>;

export interface EmployeeAccount {
  id: number;
  fullName: string;
  username: string;
  role: Role;
  blocked: boolean;
}
