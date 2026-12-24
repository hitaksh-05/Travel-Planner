import { AlertCircle, Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { Confirm } from '@/components/ui/Confirm';
import { problemText } from '@/lib/client/errorText';
import type { TripEditor } from '@/lib/client/useTripEdit';
import type { ConfirmDetails, TripView } from '@/lib/domain/types';

/** Of `top-20`. */
const STICKY_TOP = 80;

/** Says what becomes of the edits. It stays in view while the page scrolls. */
export function Saving({ edit }: { edit: TripEditor }) {
  const t = useTranslations('trip.saving');
  const { status, conflict } = edit;
  const problems = useUncovered(status === 'failed' || conflict !== null);
  return (
    <div ref={problems} data-problems className="sticky top-20 z-30 !my-0">
      {/* Takes no room, so that nothing moves when it comes and goes. */}
      <div role="status" className="h-0 flex justify-end pointer-events-none">
        {(status === 'saving' || status === 'saved') && (
          <span
            key={status}
            className={`h-8 mt-2 px-3 flex items-center gap-1.5 rounded-full text-xs font-semibold shadow-md bg-[var(--deep-forest)] text-[var(--warm-ivory)] ${status === 'saved' ? 'saved-note' : ''}`}
          >
            {status === 'saved' && <Check className="w-3.5 h-3.5" aria-hidden />}
            {t(status)}
          </span>
        )}
      </div>
      {status === 'failed' && (
        <Problem title={t('failed')} text={problemText(edit.error)} edits={edit.unsaved}>
          <Button onClick={edit.retry}>{t('retry')}</Button>
          <Button variant="outline" onClick={edit.dismiss}>
            {t('dismiss')}
          </Button>
        </Problem>
      )}
      {conflict && (
        <Problem
          title={t(`reasons.${conflict.reason}.title`)}
          text={t(`reasons.${conflict.reason}.text`)}
          edits={conflict.edits}
        >
          <Button onClick={conflict.apply}>{t('apply', { count: conflict.edits.length })}</Button>
          <Button variant="outline" onClick={conflict.discard}>
            {t('discard')}
          </Button>
        </Problem>
      )}
    </div>
  );
}

/** Between the message and what is being edited. */
const GAP = 16;

/**
 * For an element that stays at the top while the page scrolls. When it is shown,
 * the page moves so that it does not cover what is being edited, which on a phone
 * it easily does. Until it is gone, the browser also keeps what gets the focus below it.
 */
function useUncovered(shown: boolean) {
  const cover = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!shown) return;
    const root = document.documentElement;
    // The browser first makes up for the room that the message takes in the page.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const { bottom, height } = cover.current!.getBoundingClientRect();
        root.style.scrollPaddingTop = `${STICKY_TOP + height + GAP}px`;
        const { activeElement } = document;
        // After a press on "Save", the form as a whole.
        const edited = activeElement?.matches('input, select, textarea') ? activeElement : activeElement?.closest('form, li');
        if (!edited || cover.current!.contains(edited)) return;
        const covered = bottom + GAP - edited.getBoundingClientRect().top;
        if (covered > 0) window.scrollBy({ top: -covered, behavior: 'instant' });
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      root.style.scrollPaddingTop = '';
    };
  }, [shown]);
  return cover;
}

function Problem({ title, text, edits, children }: { title: string; text: string; edits: string[]; children: ReactNode }) {
  return (
    <div role="alert" className="mt-4 p-4 sm:p-5 rounded-2xl shadow-lg bg-white border-2 border-[var(--terracotta)] text-sm space-y-3">
      <div className="flex gap-3">
        <AlertCircle className="w-5 h-5 shrink-0 text-[var(--terracotta)]" aria-hidden />
        <div className="min-w-0 space-y-1.5">
          <p className="font-semibold text-[var(--deep-forest)]">{title}</p>
          <p className="text-[var(--text-secondary)]">{text}</p>
          <ul className="max-h-32 overflow-y-auto space-y-1 whitespace-pre-wrap break-words text-[var(--text-primary)]">
            {edits.map((edit, i) => (
              <li key={i} dir="auto">
                {edit}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">{children}</div>
    </div>
  );
}

/** Asks about what a change would also do, with the exact numbers. */
export function ConfirmEdit({ details, trip, edit }: { details: ConfirmDetails; trip: TripView; edit: TripEditor }) {
  const t = useTranslations('trip.confirm');
  const { title, action, danger } = {
    extend: { title: t('extendTitle'), action: t('extend'), danger: false },
    shorten: { title: t('shortenTitle'), action: t('shorten'), danger: false },
    unschedule: { title: t('unscheduleTitle'), action: t('shorten'), danger: false },
    removeStop: { title: `${edit.asking}?`, action: t('removeStop'), danger: true },
    dropLegs: { title: `${edit.asking}?`, action: t('shorten'), danger: true },
  }[details.kind];
  const nameOf = (id: string) => trip.stops.find((stop) => stop.id === id)?.city.name ?? '';
  return (
    <Confirm
      title={title}
      action={action}
      busyText={action}
      danger={danger}
      run={async () => edit.accept()}
      // Also called after `run`, when there is nothing left to decline.
      onClose={edit.decline}
    >
      {details.kind === 'extend' && <p>{t('extendText', { count: details.nights })}</p>}
      {details.kind === 'shorten' && (
        <>
          <p>{t('shortenText')}</p>
          <ul className="list-disc pl-5 space-y-1">
            {details.stops.map(({ id, from, to }) => (
              <li key={id}>{t('shorterStop', { city: nameOf(id), from, to })}</li>
            ))}
          </ul>
          {details.unscheduled > 0 && <p>{t('unscheduled', { count: details.unscheduled })}</p>}
        </>
      )}
      {details.kind === 'unschedule' && <p>{t('unscheduled', { count: details.count })}</p>}
      {details.kind === 'removeStop' && (
        <>
          <p>{t('removeStopText', { count: details.activities })}</p>
          {details.legs && <p>{t('dropLegsText', { count: details.legs })}</p>}
        </>
      )}
      {details.kind === 'dropLegs' && <p>{t('dropLegsText', { count: details.count })}</p>}
    </Confirm>
  );
}
