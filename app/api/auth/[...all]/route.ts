import { z } from 'zod';
import { requestLocale } from '@/lib/domain/locale';
import {
  changePassword,
  confirmEmail,
  logIn,
  logOut,
  requestEmailChange,
  requestPasswordReset,
  resendConfirmation,
  resetPassword,
  signUp,
} from '@/lib/server/auth/service';
import { AppError } from '@/lib/server/errors';
import { route, type RouteHandler } from '@/lib/server/http';
import { email, linkToken, newPassword, personName, returnTo, typedPassword } from '@/lib/server/inputs';

const QUARTER_HOUR = 15 * 60;
const HOUR = 60 * 60;

/** Everything that exists under /api/auth. Limits here are per network address; the service adds ones per account. */
const routes = new Map<string, RouteHandler>([
  [
    'sign-up/email',
    route(
      {
        body: z.strictObject({ name: personName, email, password: newPassword, returnTo }),
        limit: { name: 'sign-up', max: 20, windowSec: HOUR },
      },
      ({ body, network, reply, headers }) => signUp(body, network, reply, requestLocale(headers)),
    ),
  ],
  [
    'sign-in/email',
    route(
      {
        body: z.strictObject({ email, password: typedPassword }),
        limit: { name: 'login', max: 30, windowSec: QUARTER_HOUR },
      },
      ({ body, reply }) => logIn(body, reply),
    ),
  ],
  ['sign-out', route({}, ({ headers, reply }) => logOut(headers, reply))],
  [
    'request-password-reset',
    route(
      { body: z.strictObject({ email, returnTo }), limit: { name: 'request-reset', max: 20, windowSec: HOUR } },
      ({ body, network, headers }) => requestPasswordReset(body, network, requestLocale(headers)),
    ),
  ],
  [
    'reset-password',
    route(
      {
        body: z.strictObject({ token: linkToken, password: newPassword }),
        limit: { name: 'reset', max: 30, windowSec: QUARTER_HOUR },
      },
      ({ body }) => resetPassword(body),
    ),
  ],
  [
    'change-password',
    route(
      { auth: 'user', body: z.strictObject({ currentPassword: typedPassword, newPassword }) },
      ({ user, body, headers, reply }) => changePassword(user, body, headers, reply),
    ),
  ],
  [
    'change-email',
    route(
      { auth: 'user', body: z.strictObject({ email, password: typedPassword, returnTo }) },
      ({ user, body, network, headers }) => requestEmailChange(user, body, network, requestLocale(headers)),
    ),
  ],
  [
    'send-verification-email',
    route({ auth: 'user', body: z.strictObject({ returnTo }) }, ({ user, body, network, headers }) =>
      resendConfirmation(user, body.returnTo, network, requestLocale(headers)),
    ),
  ],
  [
    'verify-email',
    route(
      { body: z.strictObject({ token: linkToken }), limit: { name: 'verify-email', max: 30, windowSec: QUARTER_HOUR } },
      ({ body }) => confirmEmail(body.token),
    ),
  ],
]);

const notFound = route({}, async () => {
  throw new AppError('NOT_FOUND');
});

export const POST: RouteHandler = async (request, context) => {
  const path = [(await context.params).all].flat().join('/');
  return (routes.get(path) ?? notFound)(request, context);
};
export const GET = notFound;
