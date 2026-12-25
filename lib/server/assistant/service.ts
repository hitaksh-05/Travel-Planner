import { MESSAGES_A_DAY, type AssistantReply } from '@/lib/domain/assistant';
import type { SessionUser } from '../auth/session';
import { getTripAndCheck } from '../check/service';
import { env } from '../env';
import { AppError } from '../errors';
import { describeError, logger } from '../logger';
import { rateLimit } from '../rateLimit';
import { INSTRUCTIONS } from './instructions';
import { describePlan, withoutEmails } from './plan';
import { AssistantError, complete, providers, type Message } from './provider';
import { readReply } from './reply';
import type { AssistantQuestion } from './schemas';

const DAY_SEC = 24 * 60 * 60;
const PER_PERSON = { max: MESSAGES_A_DAY, windowSec: DAY_SEC };
/** For each network address, so that many accounts do not help. A family or office shares one. */
const PER_NETWORK = { max: 60, windowSec: DAY_SEC };
const ALL_TOGETHER = 500;
/** For each provider. Both together stay well below `maxDuration` of the route. */
export const wait = { timeoutMs: 20_000 };

/**
 * Asks a provider about a trip, for any member of it. Changes nothing: what is
 * suggested goes through the usual routes once the person applies it. Neither
 * questions nor answers are stored or logged.
 */
export async function askAssistant(
  { user, network }: { user: SessionUser; network: string },
  tripId: string,
  { question, earlier }: AssistantQuestion,
): Promise<AssistantReply> {
  const toAsk = providers();
  if (toAsk.length === 0) throw new AppError('NOT_FOUND');
  // No connection to the database is held while the provider thinks.
  const { trip, check } = await getTripAndCheck(user.id, tripId);
  if (!user.emailConfirmed) throw new AppError('EMAIL_UNCONFIRMED');
  // In this order, so that someone who is over their own limit takes nothing from the others.
  await rateLimit('assistant', user.id, PER_PERSON);
  await rateLimit('assistant-network', network, PER_NETWORK);
  await rateLimit('assistant-all', 'all', { max: env().ASSISTANT_DAILY_LIMIT ?? ALL_TOGETHER, windowSec: DAY_SEC });

  const plan = describePlan(trip, check);
  const mayChange = trip.role !== 'viewer';
  const messages: Message[] = [
    { role: 'system', content: INSTRUCTIONS },
    {
      role: 'user',
      // Earlier answers are data too: they come from the browser, so they could say anything.
      content: JSON.stringify({
        plan: plan.sent,
        earlier: earlier.map((each) => ({ question: withoutEmails(each.question), answer: withoutEmails(each.answer) })),
        mayChange,
        question: withoutEmails(question),
      }),
    },
  ];
  const about = { version: trip.version, unseen: plan.unseen };
  for (const provider of toAsk) {
    try {
      const written = await complete(provider, messages, AbortSignal.timeout(wait.timeoutMs));
      return { ...(await readReply(written, { question, plan, mayChange })), ...about };
    } catch (error) {
      if (!(error instanceof AssistantError)) throw error;
      // Only a refused key needs the owner to do something.
      const refused = error.status === 401 || error.status === 403;
      logger[refused ? 'error' : 'warn']('assistant_failed', { provider: provider.name, error: describeError(error) });
    }
  }
  return { kind: 'unavailable', text: '', changes: [], unusable: 0, ...about };
}
