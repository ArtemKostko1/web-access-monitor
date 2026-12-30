/** Returns true when a Prisma or driver error carries the given Prisma error code. */
export function hasPrismaCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === code
  );
}

function readOriginalCode(value: unknown): unknown {
  if (
    typeof value === 'object' &&
    value !== null &&
    'originalCode' in value
  )
    return value.originalCode;
  return undefined;
}

/** Extracts the PostgreSQL SQLSTATE from a driver adapter error, unwrapping Prisma P2010 metadata when present. */
export function getDriverOriginalCode(error: unknown): unknown {
  if (typeof error !== 'object' || error === null) return undefined;
  if ('cause' in error) {
    const fromCause =
      typeof error.cause === 'object' && error.cause !== null
        ? readOriginalCode(error.cause)
        : undefined;
    if (fromCause !== undefined) return fromCause;
  }
  if (!('meta' in error)) return undefined;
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
  return readOriginalCode(adapter.cause);
}

/** Detects transaction serialization conflicts reported either as P2034 or as SQLSTATE 40001 via the pg adapter. */
export function isSerializationConflict(error: unknown): boolean {
  return hasPrismaCode(error, 'P2034') || getDriverOriginalCode(error) === '40001';
}
