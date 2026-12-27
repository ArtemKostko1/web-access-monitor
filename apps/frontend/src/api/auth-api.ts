import { baseApi } from './base-api';

import type { LoginCredentials, TokenPair } from '../types/auth';

const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation<TokenPair, LoginCredentials>({
      query: (body) => ({ url: 'auth/login', method: 'POST', body }),
    }),
  }),
});

export const { useLoginMutation } = authApi;
