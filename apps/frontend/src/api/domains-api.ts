import { baseApi } from './base-api';
import type { Category } from './categories-api';
export interface Domain {
  id: number;
  name: string;
  category: Category;
}
export interface DomainQuery {
  token: string;
  search: string;
  categoryId: string;
  sort: string;
  direction: string;
  page: number;
  limit: number;
}
const api = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    domains: builder.query<{ items: Domain[]; total: number }, DomainQuery>({
      query: ({ token, ...params }) => ({
        url: 'domains',
        params: Object.fromEntries(
          Object.entries(params).filter(([, value]) => value !== ''),
        ),
        headers: { Authorization: `Bearer ${token}` },
      }),
      providesTags: ['Domains'],
    }),
    saveDomain: builder.mutation<
      Domain,
      { token: string; id?: number; name: string; categoryId?: number }
    >({
      query: ({ token, id, ...body }) => ({
        url: id ? `domains/${id}` : 'domains',
        method: id ? 'PATCH' : 'POST',
        body,
        headers: { Authorization: `Bearer ${token}` },
      }),
      invalidatesTags: (_result, error) => (error ? [] : ['Domains']),
    }),
    deleteDomain: builder.mutation<void, { token: string; id: number }>({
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
