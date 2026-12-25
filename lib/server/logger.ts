import { DrizzleQueryError } from 'drizzle-orm';
import { DatabaseError } from 'pg';
import { reportFault } from './monitoring';

type Fields = Record<string, unknown>;

function write(level: 'info' | 'warn' | 'error', event: string, fields: Fields): void {
  console[level](JSON.stringify({ level, time: new Date().toISOString(), event, ...fields }));
}

/**
 * One JSON line per event. Never pass passwords, tokens or email contents, and
 * pass caught errors through `describeError`. Errors also go to Sentry, if it is set up.
 */
export const logger = {
  info: (event: string, fields: Fields = {}) => write('info', event, fields),
  warn: (event: string, fields: Fields = {}) => write('warn', event, fields),
  error: (event: string, fields: Fields = {}) => {
    write('error', event, fields);
    reportFault(event, fields);
  },
};

/** What is safe to log about an error. Database messages are left out, because they repeat people's data. */
export function describeError(error: unknown): Fields {
  if (!(error instanceof Error)) return { type: typeof error };
  const stack = error.stack?.split('\n').filter((line) => /^\s+at /.test(line)).slice(0, 8);
  const cause = error.cause === undefined ? {} : { cause: describeError(error.cause) };
  if (error instanceof DrizzleQueryError) return { name: 'DrizzleQueryError', query: error.query, stack, ...cause };
  if (error instanceof DatabaseError) {
    const { code, schema, table, column, constraint } = error;
    return { name: 'DatabaseError', code, schema, table, column, constraint };
  }
  return { name: error.name, message: error.message, stack, ...cause };
}
