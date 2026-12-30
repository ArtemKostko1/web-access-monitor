import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { API_BASE_URL } from '../config/api';

const query = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  credentials: 'same-origin',
  prepareHeaders: (headers) => {
    headers.set('X-Requested-With', 'XMLHttpRequest');
    return headers;
  },
});

export const SERVER_UNAVAILABLE = 'app:server-unavailable';

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: async (args, api, options) => {
    const result = await query(args, api, options);
    if (
      api.endpoint !== 'login' &&
      api.endpoint !== 'createEmployee' &&
      api.endpoint !== 'domains' &&
      api.endpoint !== 'saveDomain' &&
      api.endpoint !== 'deleteDomain' &&
      api.endpoint !== 'categories' &&
      api.endpoint !== 'createCategory' &&
      api.endpoint !== 'updateCategory' &&
      api.endpoint !== 'deleteCategory' &&
      api.endpoint !== 'departments' &&
      api.endpoint !== 'createDepartment' &&
      api.endpoint !== 'updateDepartment' &&
      api.endpoint !== 'departmentEmployees' &&
      api.endpoint !== 'transferDepartmentEmployees' &&
      api.endpoint !== 'deleteDepartment' &&
      api.endpoint !== 'roles' &&
      result.error &&
      (result.error.status === 'FETCH_ERROR' ||
        result.error.status === 'TIMEOUT_ERROR')
    )
      window.dispatchEvent(new Event(SERVER_UNAVAILABLE));
    return result;
  },
  tagTypes: ['Employees', 'Departments', 'Categories', 'Domains'],
  endpoints: () => ({}),
});
