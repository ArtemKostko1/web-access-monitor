import { baseApi } from './base-api';
import type { Role } from '../types/role';
import type {
  CreateEmployee,
  EmployeeQuery,
  EmployeesPageResult,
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
      {
        id: number;
        fullName: string;
        username: string;
        role: Role;
        blocked: boolean;
      },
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
  }),
});
export const { useEmployeesQuery, useCreateEmployeeMutation } = employeesApi;
