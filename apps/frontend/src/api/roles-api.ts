import { baseApi } from './base-api';
import type { Role } from './employees-api';

export interface RoleOption {
  code: Role;
  title: string;
}
const rolesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    roles: builder.query<RoleOption[], string>({
      query: (token) => ({
        url: 'roles',
        headers: { Authorization: `Bearer ${token}` },
      }),
    }),
  }),
});
export const { useRolesQuery } = rolesApi;
