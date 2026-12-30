import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { API_BASE_URL } from '../config/api';
import { isNetworkError } from './api-error';

const query = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  credentials: 'same-origin',
  prepareHeaders: (headers) => {
    headers.set('X-Requested-With', 'XMLHttpRequest');
    return headers;
  },
});

export const SERVER_UNAVAILABLE = 'app:server-unavailable';

export interface BaseEndpointExtraOptions {
  skipServerUnavailableEvent?: boolean;
}

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: async (
    args,
    api,
    extraOptions: BaseEndpointExtraOptions & Parameters<typeof query>[2],
  ) => {
    const { skipServerUnavailableEvent, ...baseOptions } = extraOptions ?? {};
    const result = await query(args, api, baseOptions);
    if (
      !skipServerUnavailableEvent &&
      result.error &&
      isNetworkError(result.error)
    )
      window.dispatchEvent(new Event(SERVER_UNAVAILABLE));
    return result;
  },
  tagTypes: ['Employees', 'Departments', 'Categories', 'Domains'],
  endpoints: () => ({}),
});
