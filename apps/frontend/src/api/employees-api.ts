import { baseApi } from './base-api';
export type Role = 'ADMIN' | 'ANALYST' | 'EMPLOYEE';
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
}
const employeesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    employees: builder.query<
      EmployeesPageResult,
      { params: EmployeeQuery; accessToken: string }
    >({
      query: ({ params, accessToken }) => ({
        url: 'users',
        params,
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    }),
  }),
});
export const { useEmployeesQuery } = employeesApi;
