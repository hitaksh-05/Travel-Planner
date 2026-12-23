import { useTranslations } from 'next-intl';
import { SelectField, TextField } from '@/components/ui/Field';
import { useStatus } from '@/components/ui/Status';
import { changedFields } from '@/lib/client/changedFields';
import { formatDate, formatMoney, moneyInput, parseMoneyInput } from '@/lib/client/format';
import { addExpense, changeExpense, type ExpenseBody } from '@/lib/client/moneyEdits';
import { FieldProblem, useForm } from '@/lib/client/useForm';
import { useTyped } from '@/lib/client/useTyped';
import type { Category } from '@/lib/domain/budget';
import type { ExpenseView, TripView } from '@/lib/domain/types';
import { CATEGORIES } from './categories';
import { datesOf, useDateName } from './days';
import { FormEnd } from './FormEnd';
import type { TabProps } from './TripPage';

interface ExpenseValues {
  title: string;
  category: Category;
  amount: string;
  /** That the amount was typed in. The trip's own can change while the form is open. */
  currency: string;
  /** Empty for none. */
  date: string;
  /** Only counts while the question is shown. */
  replace: boolean;
}

export const expenseDraft = (trip: TripView, expense?: ExpenseView) => (expense ? `expense:${expense.id}` : `new-expense:${trip.id}`);

function startValues({ currency }: TripView, expense?: ExpenseView): ExpenseValues {
  const { title = '', category = 'transport', amountMinor, date } = expense ?? {};
  const amount = amountMinor === undefined ? '' : moneyInput(amountMinor, currency);
  return { title, category, amount, currency, date: date ?? '', replace: true };
}

/** The category whose estimate its first expense may replace, or null if there is nothing to ask. */
function estimateToReplace(trip: TripView, category: Category, expense?: ExpenseView): 'accommodation' | 'food' | null {
  if (category !== 'accommodation' && category !== 'food') return null;
  const isOn = category === 'food' ? trip.estimateFood : trip.estimateAccommodation;
  return isOn && !trip.expenses.some((each) => each.category === category) && expense?.category !== category ? category : null;
}

/** For a new expense, or for changing one. */
export function ExpenseForm({ me, trip, edit, expense, onClose }: TabProps & { expense?: ExpenseView; onClose(): void }) {
  const t = useTranslations('trip.budget.expenses');
  const texts = useTranslations('trip');
  const amountWrong = useTranslations('newTrip.fields')('targetWrong');
  const showStatus = useStatus();
  const { values, change, start, restored } = useTyped(me.id, expenseDraft(trip, expense), startValues(trip, expense));
  const replaced = estimateToReplace(trip, values.category, expense);

  const read = ({ title, category, amount, currency, date }: ExpenseValues): ExpenseBody => {
    const amountMinor = parseMoneyInput(amount, currency);
    if (amountMinor === null) throw new FieldProblem({ amountMinor: amountWrong });
    return { title, category, amountMinor, date: date || null };
  };
  const { onSubmit, busy, error, fields } = useForm(async () => {
    const typed = read(values);
    const answer = replaced && { replaceEstimate: values.replace };
    if (!expense) {
      const outcome = await edit.submit(addExpense({ ...typed, ...answer }, values.currency));
      if (outcome === 'saved') showStatus(t('added', { name: typed.title.trim() }));
    } else {
      const { amountMinor, ...others } = changedFields(read(start), typed);
      const isRetyped = values.currency !== start.currency || amountMinor !== undefined;
      const changes = { ...others, ...(isRetyped && { amountMinor: typed.amountMinor }), ...answer };
      // Only an amount depends on the currency.
      const currency = isRetyped ? values.currency : trip.currency;
      if (Object.keys(changes).length > 0) await edit.submit(changeExpense(expense, changes, currency));
    }
    onClose();
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {restored && <p role="status" className="field-hint">{texts('restored')}</p>}
      <div className="grid sm:grid-cols-2 gap-4">
        <TextField
          label={t('name')}
          name="title"
          placeholder={t('nameExample')}
          dir="auto"
          required
          value={values.title}
          error={fields.title}
          onChange={(event) => change({ title: event.target.value })}
        />
        <TextField
          label={t('amount')}
          hint={t('amountHint', { currency: values.currency })}
          name="amountMinor"
          inputMode="decimal"
          autoComplete="off"
          required
          value={values.amount}
          error={fields.amountMinor}
          onChange={(event) => change({ amount: event.target.value, currency: trip.currency })}
        />
        <SelectField
          label={t('category')}
          name="category"
          options={CATEGORIES.map((value) => ({ value, label: texts(`budget.categories.${value}`) }))}
          value={values.category}
          error={fields.category}
          onChange={(event) => change({ category: event.target.value as Category })}
        />
        <DayField trip={trip} value={values.date} error={fields.date} onChange={(date) => change({ date })} />
      </div>
      {replaced && <ReplaceQuestion trip={trip} category={replaced} yes={values.replace} onAnswer={(replace) => change({ replace })} />}
      <FormEnd busy={busy} error={error} action={expense ? undefined : t('submit')} onCancel={onClose} />
    </form>
  );
}

function DayField({ trip, value, error, onChange }: { trip: TripView; value: string; error?: string; onChange(date: string): void }) {
  const t = useTranslations('trip.budget.expenses');
  const dateName = useDateName(trip);
  const days = datesOf(trip).map(({ date }) => ({ value: date, label: dateName(date) }));
  const isOutside = value !== '' && !days.some((day) => day.value === value);
  return (
    <SelectField
      label={t('day')}
      name="date"
      options={[
        { value: '', label: t('noDay') },
        ...(isOutside ? [{ value, label: t('outsideOption', { date: formatDate(value, 'date') }) }] : []),
        ...days,
      ]}
      value={value}
      error={error}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

interface ReplaceQuestionProps {
  trip: TripView;
  category: 'accommodation' | 'food';
  yes: boolean;
  onAnswer(yes: boolean): void;
}

/** Only the traveller knows whether a first hotel is all of them. */
function ReplaceQuestion({ trip, category, yes, onAnswer }: ReplaceQuestionProps) {
  const t = useTranslations('trip.budget.expenses');
  const { estimateMinor } = trip.budget.categories[category];
  const name = t(`replaceNames.${category}`);
  return (
    <fieldset className="p-4 rounded-xl space-y-2 text-sm bg-white border border-[var(--border)]">
      <legend className="contents font-semibold text-[var(--deep-forest)]">
        <span className="block font-semibold">
          {estimateMinor > 0
            ? t('replaceAmount', { category: name, amount: formatMoney(estimateMinor, trip.currency) })
            : t('replace', { category: name })}
        </span>
      </legend>
      {[true, false].map((answer) => (
        <label key={String(answer)} className="flex items-center gap-3 min-h-11 cursor-pointer">
          <input
            type="radio"
            name="replaceEstimate"
            checked={yes === answer}
            onChange={() => onAnswer(answer)}
            className="w-5 h-5 shrink-0 accent-[var(--terracotta)]"
          />
          {t(answer ? 'replaceYes' : 'replaceNo')}
        </label>
      ))}
    </fieldset>
  );
}
