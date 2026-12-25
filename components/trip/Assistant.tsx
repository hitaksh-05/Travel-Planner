import { Check } from 'lucide-react';
import Link from 'next/link';
import { NextIntlClientProvider, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { whereIs } from '@/components/catalogue/options';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { canEdit } from '@/lib/client/access';
import { ApiError } from '@/lib/client/api';
import { problemText } from '@/lib/client/errorText';
import { formatDate } from '@/lib/client/format';
import { addActivity, addStop, moveToDay, removeStop, setLegMode, setNights } from '@/lib/client/tripEdits';
import { useAssistant, type Chat, type Turn } from '@/lib/client/useAssistant';
import type { TripEdit } from '@/lib/client/useTripEdit';
import { MAX_QUESTION, MESSAGES_A_DAY, type AssistantChange, type AssistantReply } from '@/lib/domain/assistant';
import { addDays } from '@/lib/domain/dates';
import type { TripView } from '@/lib/domain/types';
import assistant from '@/messages/en.assistant.json';
import en from '@/messages/en.json';
import type { TabProps } from './TripPage';

// Only loaded with this tab.
const texts = { ...en, ...assistant };

/** Answers questions about the trip and suggests changes, which only the person can apply. */
export function Assistant(props: TabProps) {
  return (
    <NextIntlClientProvider locale="en" messages={texts} timeZone="UTC">
      <Content {...props} />
    </NextIntlClientProvider>
  );
}

function Content({ me, trip, edit }: TabProps) {
  const t = useTranslations('assistant');
  const chat = useAssistant(me.id, trip.id);
  return (
    <Panel title={t('title')}>
      <div className="space-y-3 text-sm text-[var(--text-secondary)]">
        <p>
          {t('text')} {t(canEdit(trip) ? 'suggests' : 'viewer')}
        </p>
        <p className="text-xs text-[var(--text-muted)]">
          {t('privacy')}{' '}
          <Link href="/privacy" className="underline">
            {t('more')}
          </Link>
        </p>
      </div>
      {/* Always there, so that answers are read out. */}
      <div role="log" aria-label={t('chat')} className="space-y-6">
        {chat.turns.map((turn) => (
          <Exchange key={turn.id} turn={turn} mark={chat.mark} trip={trip} edit={edit} />
        ))}
      </div>
      {me.emailConfirmed ? <Ask chat={chat} /> : <p className="font-semibold text-sm">{t('unconfirmed')}</p>}
    </Panel>
  );
}

function Ask({ chat: { turns, waiting, ask } }: { chat: Chat }) {
  const t = useTranslations('assistant');
  const [text, setText] = useState('');
  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const question = text.trim();
    if (waiting || !question) return;
    setText('');
    // It comes back, unless they are typing the next one already.
    if (!(await ask(question))) setText((typed) => typed || question);
  };
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {turns.length === 0 && <p className="text-sm text-[var(--text-muted)]">{t('examples')}</p>}
      <Field label={t('question')} hint={t('hint', { max: MAX_QUESTION, count: MESSAGES_A_DAY })}>
        {(props) => (
          <textarea {...props} rows={3} dir="auto" required maxLength={MAX_QUESTION} value={text} onChange={(event) => setText(event.target.value)} />
        )}
      </Field>
      <Button type="submit" busy={waiting}>
        {t(waiting ? 'asking' : 'ask')}
      </Button>
    </form>
  );
}

type Shown = Pick<TabProps, 'trip' | 'edit'> & Pick<Chat, 'mark'>;

function Exchange({ turn, ...shown }: Shown & { turn: Turn }) {
  const t = useTranslations('assistant');
  const { question, reply, error } = turn;
  return (
    <div className="space-y-3 text-sm">
      <div className="ml-6 sm:ml-16 p-4 rounded-2xl bg-[var(--sand-light)] text-[var(--deep-forest)]">
        <p className="text-xs font-semibold">{t('you')}</p>
        <p dir="auto" className="whitespace-pre-wrap break-words">{question}</p>
      </div>
      <div className="mr-6 sm:mr-16 p-4 rounded-2xl space-y-3 bg-[var(--ivory-dim)] text-[var(--text-primary)]">
        <p className="text-xs font-semibold text-[var(--deep-forest)]">{t('title')}</p>
        {error !== undefined && <Failure error={error} />}
        {!reply && error === undefined && <p>{t('asking')}</p>}
        {reply && <Reply {...shown} turnId={turn.id} applied={turn.applied} reply={reply} />}
      </div>
    </div>
  );
}

function Failure({ error }: { error: unknown }) {
  const t = useTranslations('assistant');
  const { retryAfterSec = 0 } = ((error instanceof ApiError && error.details) || {}) as { retryAfterSec?: number };
  // Shorter waits are for asking too fast.
  const isUsedUp = retryAfterSec > 60;
  return <p>{isUsedUp ? t('limit', { count: Math.ceil(retryAfterSec / 3600) }) : problemText(error)}</p>;
}

function Reply({ reply, turnId, applied, trip, edit, mark }: Shown & { reply: AssistantReply; turnId: string; applied: Turn['applied'] }) {
  const t = useTranslations('assistant');
  const { kind, text, changes, unusable, unseen, version } = reply;
  const inWords = useChangeText(trip);
  const editable = canEdit(trip);
  const isBusy = edit.status === 'saving' || edit.confirm !== null;
  const open = changes.map((_, i) => i).filter((i) => !applied[i]);

  const apply = async (wanted: number[]) => {
    if (isBusy) return;
    // The version makes the page ask first if someone else changed the trip since the answer.
    const opened = { version };
    for (const i of wanted) {
      const change = editOf(trip, changes[i]);
      const words = inWords(changes[i]);
      if (!change || !words) continue;
      mark(turnId, i, { saved: false, words });
      const outcome = await edit.run(change, opened);
      mark(turnId, i, outcome === 'saved' ? { saved: true, words } : undefined);
      if (outcome !== 'saved') return;
    }
  };
  return (
    <>
      <p dir="auto" className="whitespace-pre-wrap break-words">
        {kind === 'answer' ? text || t('onlyChanges') : t(kind)}
      </p>
      {unseen > 0 && <p className="text-xs text-[var(--text-secondary)]">{t('unseen', { count: unseen })}</p>}
      {changes.length > 0 && editable && (
        <>
          <ul aria-label={t('changes')} className="divide-y divide-[var(--border)]">
            {changes.map((change, i) => {
              const words = applied[i]?.words ?? inWords(change);
              return (
                <li key={i} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <span dir="auto" className="min-w-0 break-words font-semibold">{words ?? t('gone')}</span>
                  {applied[i]?.saved ? (
                    <span className="flex items-center gap-1.5 font-semibold text-[var(--deep-forest)]">
                      <Check className="w-4 h-4" aria-hidden /> {t('applied')}
                    </span>
                  ) : (
                    words && (
                      <Button variant="outline" aria-label={t('applyOne', { change: words })} busy={isBusy || applied[i] !== undefined} onClick={() => void apply([i])}>
                        {t('apply')}
                      </Button>
                    )
                  )}
                </li>
              );
            })}
          </ul>
          {open.length > 1 && (
            <Button busy={isBusy} onClick={() => void apply(open)}>
              {t('applyAll')}
            </Button>
          )}
        </>
      )}
      {unusable > 0 && editable && <p className="text-xs text-[var(--text-secondary)]">{t('unusable', { count: unusable })}</p>}
    </>
  );
}

/** The same edit that the other parts of the page would make. Null if what it is about has gone. */
function editOf(trip: TripView, change: AssistantChange): TripEdit | null {
  if (change.do === 'addStop') return addStop(change.city, change.nights);
  if (change.do === 'moveActivity') {
    const stop = trip.stops.find(({ activities }) => activities.some(({ id }) => id === change.activityId));
    const activity = stop?.activities.find(({ id }) => id === change.activityId);
    return stop && activity ? moveToDay(stop, activity, change.dayOffset) : null;
  }
  const stop = trip.stops.find(({ id }) => id === change.stopId);
  if (!stop) return null;
  switch (change.do) {
    case 'removeStop':
      return removeStop(stop);
    case 'setNights':
      return setNights(stop, change.nights);
    case 'addActivity':
      return addActivity(stop, change.name, { name: change.name, dayOffset: change.dayOffset });
    case 'setMode': {
      const leg = trip.legs.find(({ fromStopId }) => fromStopId === stop.id);
      return leg ? setLegMode(trip, leg, change.mode) : null;
    }
  }
}

/** Written by the page itself from what would be sent, never by the assistant. */
function useChangeText(trip: TripView): (change: AssistantChange) => string | null {
  const t = useTranslations('assistant');
  return (change) => {
    if (change.do === 'addStop') return t('newStop', { city: change.city.name, where: whereIs(change.city), count: change.nights });
    const text = editOf(trip, change)?.text;
    if (text === undefined || change.do !== 'addActivity') return text ?? null;
    const { arrival } = trip.stops.find(({ id }) => id === change.stopId)!;
    return change.dayOffset === null ? t('withoutDay', { text }) : t('onDay', { text, date: formatDate(addDays(arrival, change.dayOffset), 'day') });
  };
}
