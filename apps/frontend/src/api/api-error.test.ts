import { describe, expect, it } from 'vitest';
import {
  getApiErrorMessage,
  getApiErrorMessageText,
  getApiErrorStatus,
  isNetworkError,
} from './api-error';

describe('getApiErrorStatus', () => {
  it('extracts numeric HTTP statuses and RTK network status codes', () => {
    expect(getApiErrorStatus({ status: 409, data: {} })).toBe(409);
    expect(getApiErrorStatus({ status: 'FETCH_ERROR' })).toBe('FETCH_ERROR');
    expect(getApiErrorStatus({ status: 'TIMEOUT_ERROR' })).toBe(
      'TIMEOUT_ERROR',
    );
  });

  it('returns undefined for unsupported statuses and non-objects', () => {
    expect(getApiErrorStatus({ status: 'PARSING_ERROR' })).toBeUndefined();
    expect(getApiErrorStatus(null)).toBeUndefined();
    expect(getApiErrorStatus('error')).toBeUndefined();
    expect(getApiErrorStatus(new Error('fail'))).toBeUndefined();
  });
});

describe('isNetworkError', () => {
  it('detects indeterminate network and timeout failures', () => {
    expect(isNetworkError({ status: 'FETCH_ERROR' })).toBe(true);
    expect(isNetworkError({ status: 'TIMEOUT_ERROR' })).toBe(true);
    expect(isNetworkError({ status: 503 })).toBe(false);
  });
});

describe('getApiErrorMessage', () => {
  it('extracts string message from error response data', () => {
    expect(
      getApiErrorMessage({ status: 409, data: { message: 'Дубликат' } }),
    ).toBe('Дубликат');
    expect(getApiErrorMessage({ status: 500, data: {} })).toBeUndefined();
    expect(getApiErrorMessage(undefined)).toBeUndefined();
  });
});

describe('getApiErrorMessageText', () => {
  it('extracts a string message or joins an array of string messages', () => {
    expect(
      getApiErrorMessageText({ status: 409, data: { message: 'Дубликат' } }),
    ).toBe('Дубликат');
    expect(
      getApiErrorMessageText({
        status: 400,
        data: { message: ['Первое', 'Второе'] },
      }),
    ).toBe('Первое. Второе');
  });

  it('returns undefined for non-string messages and malformed payloads', () => {
    expect(
      getApiErrorMessageText({ status: 400, data: { message: [1, 2] } }),
    ).toBeUndefined();
    expect(getApiErrorMessageText({ status: 400, data: {} })).toBeUndefined();
    expect(getApiErrorMessageText(null)).toBeUndefined();
  });
});
