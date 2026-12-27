import { baseApi } from './base-api';

import type { LoginCredentials, AccessTokenResponse } from '../types/auth';

const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation<AccessTokenResponse, LoginCredentials>({
      query: (body) => ({ url: 'auth/login', method: 'POST', body }),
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
  useLoginMutation,
  useRefreshMutation,
  useActivityMutation,
  useLogoutMutation,
} = authApi;
