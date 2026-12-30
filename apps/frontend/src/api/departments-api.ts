import { baseApi } from './base-api';
import type { Department, DepartmentEmployee } from '../types/department';

const departmentsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    departments: builder.query<Department[], string>({
      extraOptions: { skipServerUnavailableEvent: true },
      providesTags: ['Departments'],
      query: (token) => ({
        url: 'departments',
        headers: { Authorization: `Bearer ${token}` },
      }),
    }),
    departmentEmployees: builder.query<
      DepartmentEmployee[],
      { id: number; accessToken: string }
    >({
      extraOptions: { skipServerUnavailableEvent: true },
      query: ({ id, accessToken }) => ({
        url: `departments/${id}/employees`,
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    }),
    transferDepartmentEmployees: builder.mutation<
      void,
      {
        id: number;
        accessToken: string;
        employeeIds: number[];
        departmentId: number;
      }
    >({
      extraOptions: { skipServerUnavailableEvent: true },
      query: ({ id, accessToken, ...body }) => ({
        url: `departments/${id}/transfers`,
        method: 'POST',
        body,
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      invalidatesTags: (_result, error) => (error ? [] : ['Employees']),
    }),
    deleteDepartment: builder.mutation<
      void,
      { id: number; accessToken: string }
    >({
      extraOptions: { skipServerUnavailableEvent: true },
      query: ({ id, accessToken }) => ({
        url: `departments/${id}`,
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      invalidatesTags: (_result, error) =>
        error ? [] : ['Departments', 'Employees'],
    }),
    createDepartment: builder.mutation<
      Department,
      { accessToken: string; name: string }
    >({
      extraOptions: { skipServerUnavailableEvent: true },
      query: ({ accessToken, name }) => ({
        url: 'departments',
        method: 'POST',
        body: { name },
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      invalidatesTags: (_result, error) => (error ? [] : ['Departments']),
    }),
    updateDepartment: builder.mutation<
      Department,
      { accessToken: string; id: number; name: string }
    >({
      extraOptions: { skipServerUnavailableEvent: true },
      query: ({ accessToken, id, name }) => ({
        url: `departments/${id}`,
        method: 'PATCH',
        body: { name },
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      invalidatesTags: (_result, error) =>
        error ? [] : ['Departments', 'Employees'],
    }),
  }),
});
export const {
  useDepartmentsQuery,
  useDepartmentEmployeesQuery,
  useDeleteDepartmentMutation,
  useTransferDepartmentEmployeesMutation,
  useCreateDepartmentMutation,
  useUpdateDepartmentMutation,
} = departmentsApi;
