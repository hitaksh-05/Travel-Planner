import { DatabaseError } from 'pg';

const UNIQUE_VIOLATION = '23505';
/** The first is for `on delete restrict`. */
const STILL_USED = ['23001', '23503'];

/** Whether the database refused a duplicate. */
export function isUniqueViolation(error: unknown): boolean {
  return codeOf(error) === UNIQUE_VIOLATION;
}

/** Whether the database refused to delete a row that others point to. */
export function isStillUsed(error: unknown): boolean {
  return STILL_USED.includes(codeOf(error) ?? '');
}

/** Drizzle wraps the original error. */
function codeOf(error: unknown): string | undefined {
  const cause = error instanceof Error && error.cause !== undefined ? error.cause : error;
  return cause instanceof DatabaseError ? cause.code : undefined;
}
