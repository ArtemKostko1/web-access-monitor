import { baseApi } from './base-api';

import type { Role } from '../types/role';
import type { LoginCredentials, AccessTokenResponse } from '../types/auth';

const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    currentAccount: builder.query<{ role: Role }, string>({
      query: (accessToken) => ({
        url: 'auth/me',
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    }),
    login: builder.mutation<AccessTokenResponse, LoginCredentials>({
      extraOptions: { skipServerUnavailableEvent: true },
      query: (body) => ({ url: 'auth/login', method: 'POST', body }),
    }),
    changePassword: builder.mutation<
      void,
      { password: string; accessToken: string }
    >({
      query: ({ password, accessToken }) => ({
        url: 'auth/change-password',
        method: 'POST',
        body: { password },
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    }),
    activity: builder.mutation<AccessTokenResponse, void>({
      query: () => ({ url: 'auth/activity', method: 'POST' }),
    }),
    logout: builder.mutation<void, void>({
      query: () => ({ url: 'auth/logout', method: 'POST' }),
    }),
    refresh: builder.mutation<AccessTokenResponse, void>({
      query: () => ({ url: 'auth/refresh', method: 'POST' }),
    }),
  }),
});

export const {
  useCurrentAccountQuery,
  useLoginMutation,
  useChangePasswordMutation,
  useRefreshMutation,
  useActivityMutation,
  useLogoutMutation,
} = authApi;
