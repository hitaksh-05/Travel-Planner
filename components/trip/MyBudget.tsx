import { Lock, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { FormError, WhenLoaded } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { useStatus } from '@/components/ui/Status';
import { ApiError } from '@/lib/client/api';
import { fieldErrors, problemText } from '@/lib/client/errorText';
import { moneyInput, parseMoneyInput } from '@/lib/client/format';
import { useFormats } from '@/lib/client/useFormats';
import { FieldProblem, useForm } from '@/lib/client/useForm';
import { useTripPart, type TripPart } from '@/lib/client/useTripPart';
import type { PrivateBudget, TripView } from '@/lib/domain/types';

interface BudgetProps {
  budget: PrivateBudget;
  part: TripPart<PrivateBudget>;
}

/** What the person plans to spend themselves. Nobody else gets it, so it is not part of the trip on this page either. */
export function MyBudget({ trip }: { trip: TripView }) {
  const t = useTranslations('group.budget');
  const part = useTripPart<PrivateBudget>(trip, 'my-budget', false);
  return (
    <Panel title={t('title')}>
      <p className="flex gap-2 text-sm text-[var(--text-secondary)]">
        <Lock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
        <span>{t('text')}</span>
      </p>
      <WhenLoaded of={part.loaded}>
        {(budget) => (
          <div className="space-y-6">
            {budget.currency !== trip.currency && isInUse(budget) && (
              <p className="text-sm font-semibold text-[var(--deep-forest)]">{t('currency', { currency: budget.currency, trip: trip.currency })}</p>
            )}
            <Target key={`${budget.targetMinor} ${budget.currency}`} budget={budget} part={part} />
            <Expenses budget={budget} part={part} />
          </div>
        )}
      </WhenLoaded>
    </Panel>
  );
}

const isInUse = ({ targetMinor, expenses }: PrivateBudget) => targetMinor !== null || expenses.length > 0;

/** Sends an amount. If it was typed in a currency that counts no longer, the input says so. */
function useSendAmount({ budget, part }: BudgetProps, input: string) {
  const t = useTranslations('group.budget');
  const showStatus = useStatus();
  return async (method: 'PUT' | 'POST', path: string, body: object) => {
    try {
      await part.change(method, path, { ...body, currency: budget.currency });
      showStatus(t('saved'));
    } catch (error) {
      if (!(error instanceof ApiError) || !fieldErrors(error).currency) throw error;
      part.reload();
      throw new FieldProblem({ [input]: t('currencyChanged') });
    }
  };
}

function Target(props: BudgetProps) {
  const t = useTranslations('group.budget');
  const { currency, targetMinor } = props.budget;
  const save = useSendAmount(props, 'targetMinor');
  const { onSubmit, busy, error, fields } = useForm(async (values) => {
    const text = String(values.get('targetMinor')).trim();
    const minor = text === '' ? null : parseMoneyInput(text, currency);
    if (minor === null && text !== '') throw new FieldProblem({ targetMinor: t('wrongAmount') });
    await save('PUT', '/my-budget', { targetMinor: minor });
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="max-w-sm">
        <TextField
          label={t('target')}
          hint={t('targetHint', { currency })}
          name="targetMinor"
          inputMode="decimal"
          autoComplete="off"
          defaultValue={targetMinor === null ? '' : moneyInput(targetMinor, currency)}
          error={fields.targetMinor}
        />
      </div>
      <FormError>{error}</FormError>
      <Button type="submit" variant="outline" busy={busy}>
        {t('saveTarget')}
      </Button>
    </form>
  );
}

function Expenses(props: BudgetProps) {
  const { formatMoney } = useFormats();
  const { budget, part } = props;
  const t = useTranslations('group.budget');
  const showStatus = useStatus();
  const { currency, targetMinor, expenses } = budget;
  const spent = expenses.reduce((sum, { amountMinor }) => sum + amountMinor, 0);
  const left = targetMinor === null ? null : targetMinor - spent;
  const remove = async (id: string) => {
    try {
      await part.change('DELETE', `/my-budget/expenses/${id}`);
      showStatus(t('removed'));
    } catch (error) {
      showStatus(problemText(error), 'error');
    }
  };
  return (
    <section className="space-y-4">
      <h3 className="font-display text-lg font-bold text-[var(--deep-forest)]">{t('expenses')}</h3>
      <p className="text-sm text-[var(--text-secondary)]">
        {t('spent')} <strong className="tabular-nums text-[var(--deep-forest)]">{formatMoney(spent, currency)}</strong>
        {left !== null && ` · ${t(left < 0 ? 'over' : 'left', { amount: formatMoney(Math.abs(left), currency) })}`}
      </p>
      {expenses.length > 0 && (
        <ul aria-label={t('expenses')} className="space-y-2">
          {expenses.map(({ id, title, amountMinor }) => (
            <li key={id} className="flex items-center gap-3 p-3 rounded-xl text-sm bg-[var(--ivory-dim)]">
              <span dir="auto" className="flex-1 min-w-0 break-words text-[var(--deep-forest)]">{title}</span>
              <span className="font-semibold tabular-nums text-[var(--deep-forest)]">{formatMoney(amountMinor, currency)}</span>
              <button
                type="button"
                className="icon-button !m-0 text-[var(--terracotta-dim)]"
                aria-label={t('remove', { name: title })}
                onClick={() => void remove(id)}
              >
                <Trash2 className="w-4 h-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <AddExpense {...props} />
    </section>
  );
}

function AddExpense(props: BudgetProps) {
  const { currency } = props.budget;
  const t = useTranslations('group.budget');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const save = useSendAmount(props, 'amountMinor');
  const { onSubmit, busy, error, fields } = useForm(async () => {
    const amountMinor = parseMoneyInput(amount, currency);
    if (amountMinor === null) throw new FieldProblem({ amountMinor: t('wrongAmount') });
    await save('POST', '/my-budget/expenses', { title, amountMinor });
    setTitle('');
    setAmount('');
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <TextField
          label={t('name')}
          name="title"
          required
          maxLength={120}
          autoComplete="off"
          value={title}
          error={fields.title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <TextField
          label={t('amount')}
          hint={t('amountHint', { currency })}
          name="amountMinor"
          required
          inputMode="decimal"
          autoComplete="off"
          value={amount}
          error={fields.amountMinor}
          onChange={(event) => setAmount(event.target.value)}
        />
      </div>
      <FormError>{error}</FormError>
      <Button type="submit" busy={busy}>
        {t('add')}
      </Button>
    </form>
  );
}
