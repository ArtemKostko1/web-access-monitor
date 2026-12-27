import { baseApi } from './base-api';

import type { LoginCredentials, TokenPair } from '../types/auth';

const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation<TokenPair, LoginCredentials>({
      query: (body) => ({ url: 'auth/login', method: 'POST', body }),
    }),
    refresh: builder.mutation<TokenPair, void>({
      query: () => ({ url: 'auth/refresh', method: 'POST' }),
    }),
  }),
});

export const { useLoginMutation, useRefreshMutation } = authApi;
