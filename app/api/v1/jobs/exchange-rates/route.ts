import { route } from '@/lib/server/http';
import { requireJobSecret } from '@/lib/server/jobs';
import { refreshRates } from '@/lib/server/rates/service';

/** Called once a day by the scheduler. */
export const GET = route({}, async ({ headers }) => {
  requireJobSecret(headers);
  return refreshRates();
});
