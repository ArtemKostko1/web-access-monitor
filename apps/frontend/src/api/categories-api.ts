import { baseApi } from './base-api';
import type { Category } from '../types/category';

const categoriesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    categories: builder.query<Category[], string>({
      extraOptions: { skipServerUnavailableEvent: true },
      providesTags: ['Categories'],
      query: (token) => ({
        url: 'categories',
        headers: { Authorization: `Bearer ${token}` },
      }),
    }),
    createCategory: builder.mutation<
      Category,
      { accessToken: string; name: string }
    >({
      extraOptions: { skipServerUnavailableEvent: true },
      query: ({ accessToken, name }) => ({
        url: 'categories',
        method: 'POST',
        body: { name },
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      invalidatesTags: (_result, error) => (error ? [] : ['Categories']),
    }),
    deleteCategory: builder.mutation<
      void,
      { accessToken: string; id: number; replacementCategoryId?: number }
    >({
      extraOptions: { skipServerUnavailableEvent: true },
      query: ({ accessToken, id, replacementCategoryId }) => ({
        url: `categories/${id}`,
        method: 'DELETE',
        body: { ...(replacementCategoryId && { replacementCategoryId }) },
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      invalidatesTags: (_result, error) =>
        error ? [] : ['Categories', 'Domains'],
    }),
    updateCategory: builder.mutation<
      Category,
      { accessToken: string; id: number; name: string }
    >({
      extraOptions: { skipServerUnavailableEvent: true },
      query: ({ accessToken, id, name }) => ({
        url: `categories/${id}`,
        method: 'PATCH',
        body: { name },
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      invalidatesTags: (_result, error) =>
        error ? [] : ['Categories', 'Domains'],
    }),
  }),
});
export const {
  useCategoriesQuery,
  useCreateCategoryMutation,
  useDeleteCategoryMutation,
  useUpdateCategoryMutation,
} = categoriesApi;
