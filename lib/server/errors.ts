import type { ErrorCode } from '@/lib/domain/types';

export const ERROR_STATUS: Record<ErrorCode, number> = {
  BAD_INPUT: 400,
  LOGIN_REQUIRED: 401,
  /** Wrong email or password; never says which. */
  LOGIN_FAILED: 401,
  /** The logged-in person's current password was wrong. */
  WRONG_PASSWORD: 403,
  /** An emailed link that was used, replaced, has expired or never existed. */
  LINK_INVALID: 400,
  EMAIL_UNCONFIRMED: 403,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  EMAIL_TAKEN: 409,
  CONFIRM_REQUIRED: 409,
  STALE_VERSION: 409,
  LIMIT_REACHED: 409,
  IN_USE: 409,
  TOO_LARGE: 413,
  RATE_LIMITED: 429,
  RATES_UNAVAILABLE: 503,
  EMAIL_QUOTA: 503,
  INTERNAL: 500,
};

/** An expected failure. The code and details are sent to the browser, so details must be safe to show. */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly details?: unknown,
  ) {
    super(code);
    this.name = 'AppError';
  }
}
