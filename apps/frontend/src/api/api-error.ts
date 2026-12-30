export type ApiErrorStatus = number | 'FETCH_ERROR' | 'TIMEOUT_ERROR';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Extracts the HTTP status code or RTK network status ('FETCH_ERROR' | 'TIMEOUT_ERROR') from an unknown error. */
export function getApiErrorStatus(error: unknown): ApiErrorStatus | undefined {
  if (!isRecord(error) || !('status' in error)) return undefined;
  const { status } = error;
  if (
    typeof status === 'number' ||
    status === 'FETCH_ERROR' ||
    status === 'TIMEOUT_ERROR'
  )
    return status;
  return undefined;
}

/** Returns true when a mutation or query failed with an indeterminate network or timeout outcome. */
export function isNetworkError(error: unknown): boolean {
  const status = getApiErrorStatus(error);
  return status === 'FETCH_ERROR' || status === 'TIMEOUT_ERROR';
}

/** Extracts a string `data.message` payload from an unknown API error when present. */
export function getApiErrorMessage(error: unknown): string | undefined {
  if (!isRecord(error) || !isRecord(error.data)) return undefined;
  return typeof error.data.message === 'string'
    ? error.data.message
    : undefined;
}

/** Extracts `data.message` as text: returns string messages directly or joins string arrays with '. '. */
export function getApiErrorDetail(error: unknown): string | undefined {
  const direct = getApiErrorMessage(error);
  if (direct !== undefined) return direct;
  if (!isRecord(error) || !isRecord(error.data)) return undefined;
  const { message } = error.data;
  if (
    Array.isArray(message) &&
    message.every((item): item is string => typeof item === 'string')
  )
    return message.join('. ');
  return undefined;
}
