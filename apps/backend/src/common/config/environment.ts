import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';

config({
  path: fileURLToPath(new URL('../../../../../.env', import.meta.url)),
  quiet: true,
});

export function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET must be set');
  return secret;
}

export function databaseUrl(): string {
  const {
    DATABASE_URL,
    POSTGRES_USER = 'web_access_monitor',
    POSTGRES_PASSWORD = '',
    POSTGRES_HOST = '127.0.0.1',
    POSTGRES_PORT = '5432',
    POSTGRES_DB = 'web_access_monitor',
  } = process.env;

  return (
    DATABASE_URL ||
    `postgresql://${encodeURIComponent(POSTGRES_USER)}:${encodeURIComponent(POSTGRES_PASSWORD)}@${POSTGRES_HOST}:${POSTGRES_PORT}/${encodeURIComponent(POSTGRES_DB)}`
  );
}

export function serverAddress(): { host: string; port: number } {
  const host = process.env.BACKEND_HOST ?? '127.0.0.1';
  const port = Number(process.env.BACKEND_PORT ?? '3000');

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('BACKEND_PORT must be an integer between 1 and 65535');
  }

  return { host, port };
}
