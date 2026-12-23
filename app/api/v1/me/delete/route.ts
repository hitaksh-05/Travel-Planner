import { z } from 'zod';
import { deleteAccount } from '@/lib/server/auth/service';
import { route } from '@/lib/server/http';
import { typedPassword } from '@/lib/server/inputs';

export const POST = route(
  { auth: 'user', body: z.strictObject({ password: typedPassword }) },
  ({ user, body, headers, reply }) => deleteAccount(user, body.password, headers, reply),
);
