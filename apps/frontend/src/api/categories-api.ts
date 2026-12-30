import { baseApi } from './base-api';
export interface Category {
  id: number;
  name: string;
  isSystem: boolean;
}
const categoriesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    categories: builder.query<Category[], string>({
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
