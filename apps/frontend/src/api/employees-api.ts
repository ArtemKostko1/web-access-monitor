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
}
export interface CreateEmployee {
  fullName: string;
  username: string;
  departmentId: number;
  role: Role;
}
const employeesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    employees: builder.query<
      EmployeesPageResult,
      { params: EmployeeQuery; accessToken: string }
    >({
      providesTags: ['Employees'],
      query: ({ params, accessToken }) => ({
        url: 'users',
        params,
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    }),
    createEmployee: builder.mutation<
      {
        id: number;
        fullName: string;
        username: string;
        role: Role;
        blocked: boolean;
      },
      CreateEmployee & { accessToken: string }
    >({
      query: ({ accessToken, ...body }) => ({
        url: 'users',
        method: 'POST',
        body,
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      invalidatesTags: (result) => (result ? ['Employees'] : []),
    }),
  }),
});
export const { useEmployeesQuery, useCreateEmployeeMutation } = employeesApi;
