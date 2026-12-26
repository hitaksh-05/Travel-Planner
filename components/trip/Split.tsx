import { Pencil, Plus, Trash2, Undo2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Confirm } from '@/components/ui/Confirm';
import { WhenLoaded } from '@/components/ui/Feedback';
import { Panel } from '@/components/ui/Panel';
import { useStatus } from '@/components/ui/Status';
import { ApiError } from '@/lib/client/api';
import { problemText } from '@/lib/client/errorText';
import { useFormats } from '@/lib/client/useFormats';
import { useTripPart, type TripPart } from '@/lib/client/useTripPart';
import type { RecordedPayment, SharedCost, SplitEvent, SplitView } from '@/lib/domain/types';
import { SplitForm } from './SplitForm';
import type { TabProps } from './TripPage';

/** With the two balances as they were seen, so that it is not recorded twice. */
interface NewPayment {
  clientToken: string;
  fromId: string;
  toId: string;
  amountMinor: number;
  currency: string;
  fromMinor: number;
  toMinor: number;
}

interface SplitProps extends TabProps {
  split: SplitView;
  part: TripPart<SplitView>;
  nameOf(id: string): string;
}

/** What the members of the trip share, and who owes whom for it. */
export function Split(props: TabProps) {
  const { me, trip } = props;
  const t = useTranslations('split');
  const part = useTripPart<SplitView>(trip, 'split', trip.memberCount > 1 ? 'calm' : false);
  return (
    <WhenLoaded of={part.loaded}>
      {(split) => {
        const gone = split.people.filter((person) => person.name === null);
        const nameOf = (id: string) => {
          const name = split.people.find((person) => person.id === id)?.name;
          if (name) return id === me.id ? t('you', { name }) : name;
          // Told apart by number, so that two of them are not read as one person.
          return gone.length > 1
            ? t('formerNumbered', { number: gone.findIndex((person) => person.id === id) + 1 })
            : t('former');
        };
        const all = { ...props, split, part, nameOf };
        return (
          <div className="space-y-8">
            <Owing {...all} />
            <Costs {...all} />
            <Payments {...all} />
            <History {...all} />
          </div>
        );
      }}
    </WhenLoaded>
  );
}

function Owing({ split, part, nameOf }: SplitProps) {
  const { formatMoney } = useFormats();
  const t = useTranslations('split.owing');
  const showStatus = useStatus();
  const [asking, setAsking] = useState<{ payment: NewPayment; text: string } | null>(null);
  return (
    <Panel title={t('title')}>
      <p className="text-sm text-[var(--text-muted)]">{t('text')}</p>
      {split.balances.length === 0 && <p className="text-sm font-semibold text-[var(--night)]">{t('none')}</p>}
      {split.balances.map(({ currency, balances, payments }) => {
        const money = (minor: number) => formatMoney(minor, currency);
        const balanceOf = (id: string) => balances.find((each) => each.personId === id)?.minor ?? 0;
        return (
          <section key={currency} className="space-y-2">
            <h3 className="font-display text-lg font-bold text-[var(--night)]">{t('currency', { currency })}</h3>
            <ul className="space-y-2">
              {payments.map(({ fromId, toId, amountMinor, recordable }) => {
                const text = t('pays', { from: nameOf(fromId), to: nameOf(toId), amount: money(amountMinor) });
                return (
                  <li key={`${fromId} ${toId}`} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl text-sm bg-[var(--peach-dim)]">
                    <span className="flex-1 basis-40 min-w-0 break-words font-semibold tabular-nums text-[var(--night)]">{text}</span>
                    {recordable && (
                      <Button
                        variant="outline"
                        aria-label={t('settleOne', { payment: text })}
                        onClick={() =>
                          setAsking({
                            text,
                            payment: {
                              clientToken: crypto.randomUUID(),
                              fromId,
                              toId,
                              amountMinor,
                              currency,
                              fromMinor: balanceOf(fromId),
                              toMinor: balanceOf(toId),
                            },
                          })
                        }
                      >
                        {t('settle')}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
            <ul aria-label={`${t('balances')}: ${currency}`} className="text-sm text-[var(--text-secondary)]">
              {balances.map(({ personId, minor }) => (
                <li key={personId} className="break-words tabular-nums">
                  {t(minor < 0 ? 'owes' : 'owed', { name: nameOf(personId), amount: money(Math.abs(minor)) })}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {asking && (
        <Confirm
          title={t('settleTitle')}
          action={t('settle')}
          busyText={t('settling')}
          run={async () => {
            try {
              await part.change('POST', '/split/payments', asking.payment);
              showStatus(t('settled'));
            } catch (error) {
              if (!(error instanceof ApiError) || error.code !== 'STALE_VERSION') throw error;
              part.reload();
              showStatus(problemText(error), 'error');
            }
          }}
          onClose={() => setAsking(null)}
        >
          <p className="break-words">{t('settleText', { payment: asking.text })}</p>
        </Confirm>
      )}
    </Panel>
  );
}

function Costs(props: SplitProps) {
  const { split } = props;
  const t = useTranslations('split.costs');
  const [adding, setAdding] = useState(false);
  return (
    <Panel title={t('title')}>
      <p className="text-sm text-[var(--text-muted)]">{t('text')}</p>
      {split.expenses.length === 0 && <p className="text-sm text-[var(--text-secondary)]">{t('none')}</p>}
      {adding ? (
        <SplitForm {...props} onClose={() => setAdding(false)} />
      ) : (
        <Button onClick={() => setAdding(true)}>
          <Plus className="w-4 h-4" aria-hidden /> {t('add')}
        </Button>
      )}
      {split.expenses.length > 0 && (
        <ul aria-label={t('title')} className="space-y-2">
          {split.expenses.map((cost) => (
            <CostRow key={cost.id} {...props} cost={cost} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function CostRow({ cost, ...props }: SplitProps & { cost: SharedCost }) {
  const { formatDate, formatMoney } = useFormats();
  const { part, nameOf } = props;
  const t = useTranslations('split.costs');
  const showStatus = useStatus();
  /** The expense as it was when its form was opened. A change goes by this version. */
  const [editing, setEditing] = useState<SharedCost | null>(null);
  const [removing, setRemoving] = useState<SharedCost | null>(null);
  const amount = formatMoney(cost.amountMinor, cost.currency);
  const names = cost.shares.map(({ personId, shareMinor }) =>
    cost.equal ? nameOf(personId) : t('share', { name: nameOf(personId), amount: formatMoney(shareMinor, cost.currency) }),
  );
  return (
    <li className="p-3 rounded-xl text-sm bg-[var(--peach-dim)]">
      {editing ? (
        <SplitForm {...props} cost={editing} onClose={() => setEditing(null)} />
      ) : (
        <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
          <div className="flex-1 basis-40 min-w-0 break-words">
            <h3 dir="auto" className="font-semibold text-[var(--night)]">{cost.title}</h3>
            <p className="text-[var(--text-secondary)]">
              {t('paidBy', { name: nameOf(cost.paidBy) })} · {t(cost.equal ? 'equally' : 'exactly', { names: names.join(', ') })}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {t('addedBy', { name: nameOf(cost.addedBy), date: formatDate(cost.createdAt.slice(0, 10), 'date') })}
            </p>
          </div>
          <span className="font-semibold tabular-nums text-[var(--night)]">{amount}</span>
          {cost.editable && (
            <div className="flex ml-auto">
              <button type="button" className="icon-button !m-0" aria-label={t('edit', { name: cost.title })} onClick={() => setEditing(cost)}>
                <Pencil className="w-4 h-4" aria-hidden />
              </button>
              <button
                type="button"
                className="icon-button !m-0 text-[var(--rust-deep)]"
                aria-label={t('remove', { name: cost.title })}
                onClick={() => setRemoving(cost)}
              >
                <Trash2 className="w-4 h-4" aria-hidden />
              </button>
            </div>
          )}
        </div>
      )}
      {removing && (
        <Confirm
          title={t('removeTitle')}
          action={t('removeAction')}
          busyText={t('removeAction')}
          danger
          run={async () => {
            try {
              await part.change('DELETE', `/split/expenses/${removing.id}`, { version: removing.version });
              showStatus(t('removed'));
            } catch (error) {
              if (!(error instanceof ApiError) || error.code !== 'STALE_VERSION') throw error;
              part.reload();
              showStatus(problemText(error), 'error');
            }
          }}
          onClose={() => setRemoving(null)}
        >
          <p className="break-words">{t('removeText', { name: removing.title, amount })}</p>
        </Confirm>
      )}
    </li>
  );
}

function Payments({ split, part, nameOf }: SplitProps) {
  const { formatDate, formatMoney } = useFormats();
  const t = useTranslations('split.payments');
  const showStatus = useStatus();
  const [undoing, setUndoing] = useState<{ payment: RecordedPayment; text: string } | null>(null);
  return (
    <Panel title={t('title')}>
      {split.payments.length === 0 && <p className="text-sm text-[var(--text-secondary)]">{t('none')}</p>}
      {split.payments.length > 0 && (
        <ul aria-label={t('title')} className="space-y-2">
          {split.payments.map((payment) => {
            const { id, fromId, toId, amountMinor, currency, createdAt, removable } = payment;
            const text = t('line', { from: nameOf(fromId), to: nameOf(toId), amount: formatMoney(amountMinor, currency) });
            return (
              <li key={id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl text-sm bg-[var(--peach-dim)]">
                <span className="flex-1 basis-40 min-w-0 break-words text-[var(--night)]">
                  {text}
                  <span className="block text-xs text-[var(--text-muted)]">{formatDate(createdAt.slice(0, 10), 'date')}</span>
                </span>
                {removable && (
                  <Button variant="outline" aria-label={t('undoOne', { payment: text })} onClick={() => setUndoing({ payment, text })}>
                    <Undo2 className="w-4 h-4" aria-hidden /> {t('undo')}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {undoing && (
        <Confirm
          title={t('undoTitle')}
          action={t('undo')}
          busyText={t('undo')}
          danger
          run={async () => {
            await part.change('DELETE', `/split/payments/${undoing.payment.id}`);
            showStatus(t('undone'));
          }}
          onClose={() => setUndoing(null)}
        >
          <p className="break-words">{t('undoText', { payment: undoing.text })}</p>
        </Confirm>
      )}
    </Panel>
  );
}

function History({ split, nameOf }: SplitProps) {
  const { formatDate, formatMoney } = useFormats();
  const t = useTranslations('split.history');
  if (split.log.length === 0) return null;
  const inWords = (event: SplitEvent) =>
    t(event.kind, {
      who: nameOf(event.actorId),
      title: event.title ?? '',
      amount: formatMoney(event.amountMinor, event.currency),
      old: event.oldAmountMinor === null ? '' : formatMoney(event.oldAmountMinor, event.oldCurrency!),
      from: event.fromId ? nameOf(event.fromId) : '',
      to: event.toId ? nameOf(event.toId) : '',
    });
  return (
    <Panel title={t('title')}>
      <ul className="space-y-2 text-sm text-[var(--text-secondary)]">
        {split.log.map((event) => (
          <li key={event.id} className="break-words">
            {inWords(event)}
            <span className="block text-xs text-[var(--text-muted)]">{formatDate(event.createdAt.slice(0, 10), 'date')}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
