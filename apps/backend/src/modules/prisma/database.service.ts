import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { databaseUrl } from '../../common/config/environment.js';
import { PrismaClient } from '../../generated/prisma/client.js';

const recoveryAttempts = 30;
const recoveryRetryDelayMs = 1000;

function getDriverOriginalCode(error: unknown): unknown {
  if (typeof error !== 'object' || error === null || !('meta' in error))
    return undefined;
  const meta = error.meta;
  if (
    typeof meta !== 'object' ||
    meta === null ||
    !('driverAdapterError' in meta)
  )
    return undefined;
  const adapter = meta.driverAdapterError;
  if (typeof adapter !== 'object' || adapter === null || !('cause' in adapter))
    return undefined;
  const cause = adapter.cause;
  if (
    typeof cause !== 'object' ||
    cause === null ||
    !('originalCode' in cause)
  )
    return undefined;
  return cause.originalCode;
}

function isRecovering(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2010' &&
    getDriverOriginalCode(error) === '57P03'
  );
}

@Injectable()
export class DatabaseService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(DatabaseService.name);

  constructor() {
    super({
      adapter: new PrismaPg({
        connectionString: databaseUrl(),
        connectionTimeoutMillis: 5000,
      }),
    });
  }

  /** Connects at startup, briefly retrying while PostgreSQL is recovering. */
  async onModuleInit(): Promise<void> {
    try {
      for (let attempt = 1; ; attempt++) {
        try {
          await this.$connect();
          await this.$queryRaw`SELECT 1`;
          break;
        } catch (error) {
          if (!isRecovering(error) || attempt >= recoveryAttempts) throw error;
          if (attempt === 1)
            this.logger.warn(
              'PostgreSQL is recovering; waiting for it to become available',
            );
          await new Promise((resolve) =>
            setTimeout(resolve, recoveryRetryDelayMs),
          );
        }
      }
      this.logger.log('Connected to PostgreSQL');
    } catch (error) {
      await this.$disconnect();
      throw error;
    }
  }

  /** Releases database connections during shutdown. */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
