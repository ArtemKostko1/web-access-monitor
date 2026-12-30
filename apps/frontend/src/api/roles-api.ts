import { baseApi } from './base-api';
import type { RoleOption } from '../types/role';

const rolesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    roles: builder.query<RoleOption[], string>({
      extraOptions: { skipServerUnavailableEvent: true },
      query: (token) => ({
        url: 'roles',
        headers: { Authorization: `Bearer ${token}` },
      }),
    }),
  }),
});
export const { useRolesQuery } = rolesApi;
