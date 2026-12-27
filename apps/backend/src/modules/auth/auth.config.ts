import '../../common/config/environment.js';

function tokenLifetime(name: string, fallback: number): number {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value <= 0 || value > 2147483647) {
    throw new Error(
      `${name} must be a positive integer in seconds (max 2147483647)`,
    );
  }
  return value;
}

export const ACCESS_TOKEN_TTL_SECONDS = tokenLifetime(
  'ACCESS_TOKEN_TTL_SECONDS',
  900,
);
export const REFRESH_SESSION_TTL_SECONDS = tokenLifetime(
  'REFRESH_TOKEN_TTL_SECONDS',
  86400,
);
