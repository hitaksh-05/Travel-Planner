import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { MAX_EARLIER, type AssistantReply } from '@/lib/domain/assistant';
import { useSend } from './queries';
import { tripPath } from './useTrip';

export interface Turn {
  id: string;
  question: string;
  /** Missing while it is on its way. */
  reply?: AssistantReply;
  error?: unknown;
  /** The suggested changes that were applied, by their place in the list. */
  applied: Partial<Record<number, Applied>>;
}

export interface Applied {
  saved: boolean;
  /** What it did. Kept, because the trip may no longer have what it was about. */
  words: string;
}

export interface Chat {
  turns: Turn[];
  waiting: boolean;
  /** False if there was no answer, so that the question can be asked again. */
  ask(question: string): Promise<boolean>;
  mark(turnId: string, change: number, as: Applied | undefined): void;
}

const NONE: Turn[] = [];

/**
 * The chat about a trip. It is only in the memory of this page, where it outlives
 * a look at another part of the trip. Logging out empties that memory.
 */
export function useAssistant(userId: string, tripId: string): Chat {
  const client = useQueryClient();
  const send = useSend();
  const queryKey = ['assistant', userId, tripId];
  const { data: turns = NONE } = useQuery<Turn[]>({ queryKey, queryFn: skipToken, initialData: NONE, staleTime: Infinity, gcTime: Infinity });

  // Without a chat to change, the person has logged out meanwhile.
  const change = (id: string, to: (turn: Turn) => Turn) =>
    client.setQueryData<Turn[]>(queryKey, (all) => all?.map((turn) => (turn.id === id ? to(turn) : turn)));

  const isWaiting = (all: Turn[]) => all.some(({ reply, error }) => !reply && error === undefined);
  return {
    turns,
    waiting: isWaiting(turns),
    ask: async (question) => {
      const before = client.getQueryData<Turn[]>(queryKey) ?? NONE;
      if (isWaiting(before)) return false;
      const id = crypto.randomUUID();
      client.setQueryData<Turn[]>(queryKey, [...before, { id, question, applied: {} }]);
      const earlier = before
        .flatMap((turn) => (turn.reply?.kind === 'answer' ? [{ question: turn.question, answer: turn.reply.text }] : []))
        .slice(-MAX_EARLIER);
      try {
        const reply = await send<AssistantReply>('POST', `${tripPath(tripId)}/assistant`, { question, earlier });
        change(id, (turn) => ({ ...turn, reply }));
        return reply.kind !== 'unavailable';
      } catch (error) {
        change(id, (turn) => ({ ...turn, error }));
        return false;
      }
    },
    mark: (turnId, index, as) => change(turnId, (turn) => ({ ...turn, applied: { ...turn.applied, [index]: as } })),
  };
}
