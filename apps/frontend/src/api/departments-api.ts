import { baseApi } from './base-api';

export interface Department {
  id: number;
  name: string;
}
const departmentsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    departments: builder.query<Department[], string>({
      query: (token) => ({
        url: 'departments',
        headers: { Authorization: `Bearer ${token}` },
      }),
    }),
  }),
});
export const { useDepartmentsQuery } = departmentsApi;
