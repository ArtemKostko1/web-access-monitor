import { baseApi } from './base-api';
import type {
  CreateEmployee,
  EmployeeAccount,
  EmployeeQuery,
  EmployeesPageResult,
  UpdateEmployee,
} from '../types/employee';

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
      EmployeeAccount,
      CreateEmployee & { accessToken: string }
    >({
      extraOptions: { skipServerUnavailableEvent: true },
      query: ({ accessToken, ...body }) => ({
        url: 'users',
        method: 'POST',
        body,
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      invalidatesTags: (result) => (result ? ['Employees'] : []),
    }),
    updateEmployee: builder.mutation<
      EmployeeAccount,
      UpdateEmployee & { id: number; accessToken: string }
    >({
      extraOptions: { skipServerUnavailableEvent: true },
      query: ({ accessToken, id, ...body }) => ({
        url: `users/${id}`,
        method: 'PATCH',
        body,
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      invalidatesTags: (_result, error) => (error ? [] : ['Employees']),
    }),
    setEmployeeBlocked: builder.mutation<
      EmployeeAccount,
      { id: number; blocked: boolean; accessToken: string }
    >({
      extraOptions: { skipServerUnavailableEvent: true },
      query: ({ accessToken, id, blocked }) => ({
        url: `users/${id}/blocked`,
        method: 'PATCH',
        body: { blocked },
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      invalidatesTags: (_result, error) => (error ? [] : ['Employees']),
    }),
    deleteEmployee: builder.mutation<void, { id: number; accessToken: string }>(
      {
        extraOptions: { skipServerUnavailableEvent: true },
        query: ({ accessToken, id }) => ({
          url: `users/${id}`,
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
        invalidatesTags: (_result, error) => (error ? [] : ['Employees']),
      },
    ),
  }),
});
export const {
  useEmployeesQuery,
  useCreateEmployeeMutation,
  useUpdateEmployeeMutation,
  useSetEmployeeBlockedMutation,
  useDeleteEmployeeMutation,
} = employeesApi;
