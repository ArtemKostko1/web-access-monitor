import { baseApi } from './base-api';
import type { Domain, DomainQuery } from '../types/domain';

const api = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    domains: builder.query<{ items: Domain[]; total: number }, DomainQuery>({
      extraOptions: { skipServerUnavailableEvent: true },
      query: ({ token, ...params }) => ({
        url: 'domains',
        params: Object.fromEntries(
          Object.entries(params).filter(
            ([, value]) => value !== undefined && value !== '',
          ),
        ),
        headers: { Authorization: `Bearer ${token}` },
      }),
      providesTags: ['Domains'],
    }),
    saveDomain: builder.mutation<
      Domain,
      { token: string; id?: number; name: string; categoryId?: number }
    >({
      extraOptions: { skipServerUnavailableEvent: true },
      query: ({ token, id, ...body }) => ({
        url: id ? `domains/${id}` : 'domains',
        method: id ? 'PATCH' : 'POST',
        body,
        headers: { Authorization: `Bearer ${token}` },
      }),
      invalidatesTags: (_result, error) => (error ? [] : ['Domains']),
    }),
    deleteDomain: builder.mutation<void, { token: string; id: number }>({
      extraOptions: { skipServerUnavailableEvent: true },
      query: ({ token, id }) => ({
        url: `domains/${id}`,
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }),
      invalidatesTags: (_result, error) => (error ? [] : ['Domains']),
    }),
  }),
});
export const {
  useDomainsQuery,
  useSaveDomainMutation,
  useDeleteDomainMutation,
} = api;
