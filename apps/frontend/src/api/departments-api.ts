import { baseApi } from './base-api';

export interface Department {
  id: number;
  name: string;
}
export interface DepartmentEmployee {
  id: number;
  fullName: string;
  username: string;
  blocked: boolean;
}
const departmentsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    departments: builder.query<Department[], string>({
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
      query: ({ id, accessToken }) => ({
        url: `departments/${id}/employees`,
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    }),
    deleteDepartment: builder.mutation<
      void,
      {
        id: number;
        accessToken: string;
        transfers: { employeeId: number; departmentId: number }[];
      }
    >({
      query: ({ id, accessToken, transfers }) => ({
        url: `departments/${id}`,
        method: 'DELETE',
        body: { transfers },
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      invalidatesTags: (_result, error) =>
        error ? [] : ['Departments', 'Employees'],
    }),
    createDepartment: builder.mutation<
      Department,
      { accessToken: string; name: string }
    >({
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
  useCreateDepartmentMutation,
  useUpdateDepartmentMutation,
} = departmentsApi;
