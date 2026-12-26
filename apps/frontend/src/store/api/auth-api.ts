import { baseApi } from './base-api';

interface LoginCredentials {
  username: string;
  password: string;
}
interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation<TokenPair, LoginCredentials>({
      query: (body) => ({ url: 'auth/login', method: 'POST', body }),
    }),
  }),
});

export const { useLoginMutation } = authApi;
