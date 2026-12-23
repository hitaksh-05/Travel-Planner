import { notifyManager, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import { useStatus } from '@/components/ui/Status';
import type { ConfirmDetails, Me, TripView } from '@/lib/domain/types';
import { ApiError } from './api';
import { dropDraft, keepDraft, readDraft } from './draft';
import { EditQueue, type OfferReason, type Outcome, type TripEdit } from './editQueue';
import { problemText } from './errorText';
import { useMe, useSend } from './queries';
import { queryKeys, tripKey } from './queryClient';
import { tripPath } from './useTrip';

export type { Outcome, TripEdit } from './editQueue';

export interface TripEditor {
  /** For edits that are saved as they are made. Resolves when it is settled; problems are shown by the page. */
  run(edit: TripEdit): Promise<Outcome>;
  /** For forms, which stay open meanwhile. Throws what the server refused, for `useForm`. */
  submit(edit: TripEdit): Promise<Outcome>;
  /** The trip with the edits that are still being saved. */
  show(trip: TripView): TripView;
  status: 'idle' | 'saving' | 'saved' | 'failed';
  /** Something new is on its way. Until it is there, an order would leave it out, and be refused. */
  adding: boolean;
  /** In words, what could not be saved, and the reason. `retry` sends all of it again, `dismiss` forgets it. */
  unsaved: string[];
  error: unknown;
  retry(): void;
  dismiss(): void;
  /** What an edit would also do. It waits for `accept` or `decline`. */
  confirm: ConfirmDetails | null;
  /** That edit in words, empty without one. */
  asking: string;
  accept(): void;
  decline(): void;
  /** Edits that need another look before they are sent. */
  conflict: { reason: OfferReason; edits: string[]; apply(): void; discard(): void } | null;
}

/** Changes a trip. Use it once per page, because its edits have to wait for each other. */
export function useTripEdit(id: string): TripEditor {
  const client = useQueryClient();
  const send = useSend();
  const showStatus = useStatus();
  const t = useTranslations('tripEdit');
  const userId = useMe().me?.id;
  const draft = `trip-edits:${id}`;

  const [queue] = useState(() => {
    const key = tripKey(id);
    return new EditQueue({
      version: () => client.getQueryData<TripView>(key)!.version,
      send: async ({ method, path, currency }, body) => {
        if (currency && currency !== client.getQueryData<TripView>(key)!.currency) throw new ApiError(409, 'CURRENCY_CHANGED');
        return send<TripView>(method, tripPath(id) + path, body);
      },
      store: async (trip) => {
        // An answer from before this change would undo it on screen.
        await client.cancelQueries({ queryKey: key });
        await client.invalidateQueries({ queryKey: queryKeys.trips, refetchType: 'none' });
        client.setQueryData(key, trip);
        // After the page has heard of the new trip, so that it never shows the old one in between.
        await new Promise<void>((resolve) => notifyManager.schedule(resolve));
      },
      keep: (userId, edits) => (edits.length > 0 ? keepDraft(userId, draft, edits) : dropDraft(userId, draft)),
      tell: ({ text }, error) => showStatus(t('lost', { text, reason: problemText(error) }), 'error'),
    });
  });
  const state = useSyncExternalStore(queue.listen, () => queue.state, () => queue.state);

  useEffect(() => {
    if (!userId || !queue.belongTo(userId)) return;
    const kept = readDraft<TripEdit[]>(userId, draft);
    if (kept) queue.restore(kept);
  }, [userId, draft, queue]);

  const onLeave = useEffectEvent(() => {
    const me = client.getQueryData<Me | null>(queryKeys.me);
    if (me === undefined) queue.end();
    else {
      queue.leave();
      if (me === null) queue.keepUnsent();
    }
  });
  useEffect(() => {
    queue.open();
    return () => onLeave();
  }, [queue]);

  /** An amount means nothing without the currency that it was typed in. */
  const inCurrency = (edit: TripEdit): TripEdit => {
    const hasAmount = Object.entries(edit.body ?? {}).some(([name, value]) => name.endsWith('Minor') && value);
    const currency = client.getQueryData<TripView>(tripKey(id))?.currency;
    return hasAmount && currency ? { currency, ...edit } : edit;
  };

  const { queue: items, asking, failed, offer, saved } = state;
  const calm = asking === null && offer === null;
  return {
    run: (edit) => queue.add(inCurrency(edit), false),
    submit: (edit) => queue.add(inCurrency(edit), true),
    show: (trip) => items.reduce((shown, { edit }) => edit.preview?.(shown) ?? shown, trip),
    status: items.length > 0 && !asking ? 'saving' : failed ? 'failed' : saved && calm ? 'saved' : 'idle',
    adding: items.some(({ edit }) => edit.method === 'POST'),
    unsaved: failed?.items.map(({ edit }) => inWords(edit)) ?? [],
    error: failed?.error ?? null,
    retry: () => queue.settleFailed(true),
    dismiss: () => queue.settleFailed(false),
    confirm: asking,
    asking: asking ? items[0].edit.text : '',
    accept: () => queue.answer(true),
    decline: () => queue.answer(false),
    conflict: offer && {
      reason: offer.reason,
      edits: offer.items.map(({ edit }) => inWords(edit)),
      apply: () => queue.settleOffer(true),
      discard: () => queue.settleOffer(false),
    },
  };
}

const inWords = ({ text, typed = [] }: TripEdit) => [text, ...typed].join(' · ');
