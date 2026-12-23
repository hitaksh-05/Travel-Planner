import { DatabaseError } from 'pg';

const UNIQUE_VIOLATION = '23505';

/** Whether the database refused a duplicate. Drizzle wraps the original error. */
export function isUniqueViolation(error: unknown): boolean {
  const cause = error instanceof Error && error.cause !== undefined ? error.cause : error;
  return cause instanceof DatabaseError && cause.code === UNIQUE_VIOLATION;
}
