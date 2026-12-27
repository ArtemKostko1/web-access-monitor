import { baseApi } from './base-api';

import type { LoginCredentials, AccessTokenResponse } from '../types/auth';

const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation<AccessTokenResponse, LoginCredentials>({
      query: (body) => ({ url: 'auth/login', method: 'POST', body }),
    }),
    refresh: builder.mutation<AccessTokenResponse, void>({
      query: () => ({ url: 'auth/refresh', method: 'POST' }),
    }),
  }),
});

export const { useLoginMutation, useRefreshMutation } = authApi;
