import { baseApi } from './base-api';

export interface Department {
  id: number;
  name: string;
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
  useCreateDepartmentMutation,
  useUpdateDepartmentMutation,
} = departmentsApi;
