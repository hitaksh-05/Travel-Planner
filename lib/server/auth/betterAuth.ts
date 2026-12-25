import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { betterAuth } from 'better-auth/minimal';
import type { ErrorCode } from '@/lib/domain/types';
import { safeReturnTo } from '@/lib/domain/returnTo';
import { getDb } from '../db/client';
import { accounts, sessions, users, verifications } from '../db/schema';
import { env } from '../env';
import { AppError } from '../errors';
import { describeError, logger } from '../logger';
import { emailLocale, sendLink } from '../mail/service';
import { clearLinks } from './links';
import { endSessions } from './passwords';

const HOUR = 60 * 60;
const DAY = 24 * HOUR;

/**
 * Better Auth stores accounts and sessions. Its own web handler is never
 * mounted: `service.ts` calls the few functions the app needs, behind the same
 * origin, size, input and rate checks as every other route.
 */
export function createAuth() {
  return betterAuth({
    baseURL: env().APP_URL,
    secret: env().AUTH_SECRET,
    database: drizzleAdapter(getDb(), {
      provider: 'pg',
      schema: { users, sessions, accounts, verifications },
      usePlural: true,
      transaction: true,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      // Counted differently here: an emoji is 2. `newPassword` applies the real limit of 128.
      maxPasswordLength: 256,
      resetPasswordTokenExpiresIn: HOUR,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url, token }) => {
        const returnTo = safeReturnTo(new URL(url).searchParams.get('callbackURL'));
        const locale = await emailLocale(user.id);
        await sendLink('reset', user.email, '/reset-password', { token, returnTo, locale });
      },
      onPasswordReset: async ({ user }) => {
        await endSessions(user.id);
        await clearLinks(user);
      },
    },
    // Renewed at most once a day.
    session: { expiresIn: 30 * DAY, updateAge: DAY },
    user: {
      additionalFields: {
        currency: { type: 'string', input: false, required: false },
        role: { type: ['user', 'admin'], input: false, required: false },
      },
    },
    // Neither the browser nor the address is stored, as the privacy policy says.
    databaseHooks: {
      session: { create: { before: async (session) => ({ data: { ...session, userAgent: null, ipAddress: null } }) } },
    },
    verification: { storeIdentifier: 'hashed' },
    advanced: {
      database: { generateId: 'uuid' },
      useSecureCookies: process.env.NODE_ENV === 'production',
      ipAddress: { disableIpTracking: true },
    },
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
    logger: {
      level: 'error',
      // Its messages can contain addresses and links, so only the error's own description is kept.
      log: (_level, _message, ...details) =>
        logger.error('auth_library_failed', { errors: details.filter((d) => d instanceof Error).map(describeError) }),
    },
  });
}

let shared: ReturnType<typeof createAuth> | undefined;

export function getAuth(): ReturnType<typeof createAuth> {
  return (shared ??= createAuth());
}

const CODES: Record<string, ErrorCode> = {
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'EMAIL_TAKEN',
  INVALID_EMAIL_OR_PASSWORD: 'LOGIN_FAILED',
  INVALID_PASSWORD: 'WRONG_PASSWORD',
  INVALID_TOKEN: 'LINK_INVALID',
  USER_NOT_FOUND: 'LINK_INVALID',
};

/** Runs a Better Auth call and turns its expected refusals into ours. */
export async function withAuthErrors<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof APIError)) throw error;
    const code = CODES[error.body?.code ?? ''] ?? (error.statusCode === 401 ? 'LOGIN_REQUIRED' : undefined);
    throw code ? new AppError(code) : error;
  }
}

/** Passes on the cookies that Better Auth set. */
export function copyCookies(from: Headers, to: Headers): void {
  for (const cookie of from.getSetCookie()) to.append('Set-Cookie', cookie);
}
