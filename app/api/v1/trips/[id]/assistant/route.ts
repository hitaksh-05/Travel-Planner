import { requestLocale } from '@/lib/domain/locale';
import { assistantQuestion } from '@/lib/server/assistant/schemas';
import { askAssistant } from '@/lib/server/assistant/service';
import { route } from '@/lib/server/http';

/** In seconds. Two providers may be asked, one after the other. */
export const maxDuration = 60;

export const POST = route(
  { auth: 'user', body: assistantQuestion, limit: { name: 'assistant-route', max: 30, windowSec: 60 } },
  ({ user, network, params, body, headers }) => askAssistant({ user, network }, params.id, body, requestLocale(headers)),
);
