import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Confirm } from '@/components/ui/Confirm';
import { Panel } from '@/components/ui/Panel';
import { canEdit } from '@/lib/client/access';
import { useFormats } from '@/lib/client/useFormats';
import { removeExpense } from '@/lib/client/moneyEdits';
import { hasTyped } from '@/lib/client/useTyped';
import type { ExpenseView } from '@/lib/domain/types';
import { CATEGORY_COLOURS } from './categories';
import { ExpenseForm, expenseDraft } from './ExpenseForm';
import type { TabProps } from './TripPage';

/** What the traveller pays besides planned activities. */
export function Expenses(props: TabProps) {
  const { me, trip, edit } = props;
  const t = useTranslations('trip.budget.expenses');
  const [adding, setAdding] = useState(() => hasTyped(me.id, expenseDraft(trip)));
  const list = useRef<HTMLUListElement>(null);
  const remove = async (expense: ExpenseView) => {
    // The button that had the focus is gone.
    if ((await edit.run(removeExpense(expense))) === 'saved' && document.activeElement === document.body) list.current?.focus();
  };
  return (
    <Panel title={t('title')}>
      <p className="text-sm text-[var(--text-muted)]">{trip.expenses.length > 0 ? t('text') : canEdit(trip) ? t('none') : t('noneYet')}</p>
      <ul ref={list} tabIndex={-1} aria-label={t('title')} className="space-y-2 outline-none">
        {trip.expenses.map((expense) => (
          <ExpenseRow key={expense.id} {...props} expense={expense} remove={() => void remove(expense)} />
        ))}
      </ul>
      {!canEdit(trip) ? null : adding ? (
        <ExpenseForm {...props} onClose={() => setAdding(false)} />
      ) : (
        <Button onClick={() => setAdding(true)}>
          <Plus className="w-4 h-4" aria-hidden /> {t('add')}
        </Button>
      )}
    </Panel>
  );
}

function ExpenseRow({ expense, remove, ...props }: TabProps & { expense: ExpenseView; remove(): void }) {
  const { formatDate, formatMoney } = useFormats();
  const { me, trip } = props;
  const t = useTranslations('trip.budget');
  const [editing, setEditing] = useState(() => hasTyped(me.id, expenseDraft(trip, expense)));
  const [removing, setRemoving] = useState(false);
  const { id, title, category, amountMinor, date } = expense;
  const amount = formatMoney(amountMinor, trip.currency);
  const when = () => {
    if (date === null) return t('expenses.spread');
    const isOutside = date < trip.startDate || date > trip.endDate;
    return isOutside ? t('expenses.outside', { date: formatDate(date, 'date') }) : formatDate(date, 'day');
  };
  return (
    <li id={`expense-${id}`} className="scroll-mt-32 p-3 rounded-xl text-sm bg-[var(--ivory-dim)]">
      {editing && canEdit(trip) ? (
        <ExpenseForm {...props} expense={expense} onClose={() => setEditing(false)} />
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <div className="flex-1 basis-40 min-w-0">
            <h3 dir="auto" className="font-semibold break-words text-[var(--deep-forest)]">{title}</h3>
            <p className="text-xs text-[var(--text-muted)]">
              <span aria-hidden className="inline-block w-2 h-2 mr-1.5 rounded-sm" style={{ background: CATEGORY_COLOURS[category] }} />
              {t(`categories.${category}`)} · {when()}
            </p>
          </div>
          <span className="font-semibold tabular-nums text-[var(--deep-forest)]">{amount}</span>
          {canEdit(trip) && (
            <div className="flex ml-auto">
              <button type="button" className="icon-button !m-0" aria-label={t('expenses.edit', { name: title })} onClick={() => setEditing(true)}>
                <Pencil className="w-4 h-4" aria-hidden />
              </button>
              <button
                type="button"
                className="icon-button !m-0 text-[var(--terracotta-dim)]"
                aria-label={t('expenses.remove', { name: title })}
                onClick={() => setRemoving(true)}
              >
                <Trash2 className="w-4 h-4" aria-hidden />
              </button>
            </div>
          )}
        </div>
      )}
      {removing && (
        <Confirm
          title={t('expenses.removeTitle')}
          action={t('expenses.removeAction')}
          busyText={t('expenses.removeAction')}
          danger
          run={async () => remove()}
          onClose={() => setRemoving(false)}
        >
          <p className="break-words">{t('expenses.removeText', { name: title, amount })}</p>
        </Confirm>
      )}
    </li>
  );
}
