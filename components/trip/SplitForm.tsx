import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { FormError } from '@/components/ui/Feedback';
import { SelectField, TextField } from '@/components/ui/Field';
import { useStatus } from '@/components/ui/Status';
import { ApiError } from '@/lib/client/api';
import { problemText } from '@/lib/client/errorText';
import { moneyInput, parseMoneyInput } from '@/lib/client/format';
import { useClientToken } from '@/lib/client/useClientToken';
import { useFormats } from '@/lib/client/useFormats';
import { FieldProblem, useForm } from '@/lib/client/useForm';
import type { TripPart } from '@/lib/client/useTripPart';
import { CURRENCIES } from '@/lib/domain/money';
import type { Me, SharedCost, SplitView, TripView } from '@/lib/domain/types';

interface SplitFormProps {
  me: Me;
  trip: TripView;
  split: SplitView;
  part: TripPart<SplitView>;
  nameOf(id: string): string;
  /** To change this one. Without it, for a new one. */
  cost?: SharedCost;
  onClose(): void;
}

/** For a new shared expense, or for changing one. */
export function SplitForm({ me, trip, split, part, nameOf, cost, onClose }: SplitFormProps) {
  const { formatMoney } = useFormats();
  const t = useTranslations('split.form');
  const amountWrong = useTranslations('newTrip.fields')('targetWrong');
  const cancel = useTranslations('common')('cancel');
  const showStatus = useStatus();
  const token = useClientToken();

  const [title, setTitle] = useState(cost?.title ?? '');
  const [currency, setCurrency] = useState(cost?.currency ?? split.expenses[0]?.currency ?? trip.currency);
  const [amount, setAmount] = useState(() => (cost ? moneyInput(cost.amountMinor, cost.currency) : ''));
  const [paidBy, setPaidBy] = useState(cost?.paidBy ?? me.id);
  const [exact, setExact] = useState(cost ? !cost.equal : false);
  // Members, and in an old expense also those it names who have left since.
  const [people] = useState(() => {
    const named = new Set(cost ? [cost.paidBy, ...cost.shares.map(({ personId }) => personId)] : []);
    return split.people.filter((person) => person.member || named.has(person.id)).map(({ id }) => id);
  });
  const [chosen, setChosen] = useState(() => new Set(cost ? cost.shares.map(({ personId }) => personId) : people));
  const [typed, setTyped] = useState<Record<string, string>>(() =>
    Object.fromEntries((cost?.equal === false ? cost.shares : []).map((s) => [s.personId, moneyInput(s.shareMinor, cost!.currency)])),
  );

  const total = parseMoneyInput(amount, currency);
  const sharers = people.filter((id) => chosen.has(id));
  /** Null for what cannot be read. Nothing typed is nothing. */
  const shareOf = (id: string) => ((typed[id] ?? '').trim() === '' ? 0 : parseMoneyInput(typed[id], currency));
  const left = total === null ? null : total - sharers.reduce((sum, id) => sum + (shareOf(id) ?? 0), 0);

  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
  };

  const { onSubmit, busy, error, fields } = useForm(async () => {
    if (total === null || total === 0) throw new FieldProblem({ amountMinor: amountWrong });
    if (sharers.length === 0) throw new FieldProblem({ split: t('nobody') });
    const shares = sharers.map((personId) => ({ personId, shareMinor: shareOf(personId) }));
    if (exact && (left !== 0 || shares.some(({ shareMinor }) => shareMinor === null))) {
      throw new FieldProblem({ split: t('mustAdd', { amount: formatMoney(total, currency) }) });
    }
    const body = {
      title,
      amountMinor: total,
      currency,
      paidBy,
      split: exact ? { kind: 'exact', shares } : { kind: 'equal', personIds: sharers },
    };
    if (!cost) {
      await part.change('POST', '/split/expenses', { ...body, clientToken: token.tokenFor(body) });
      token.renew();
      showStatus(t('added', { name: title.trim() }));
    } else {
      try {
        await part.change('PATCH', `/split/expenses/${cost.id}`, { ...body, version: cost.version });
        showStatus(t('saved'));
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'STALE_VERSION') throw error;
        // What this form was filled with is out of date, so it closes rather than overwrite.
        part.reload();
        showStatus(problemText(error), 'error');
      }
    }
    onClose();
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <TextField
          label={t('name')}
          name="title"
          dir="auto"
          required
          maxLength={120}
          autoComplete="off"
          value={title}
          error={fields.title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <TextField
          label={t('amount')}
          name="amountMinor"
          required
          inputMode="decimal"
          autoComplete="off"
          value={amount}
          error={fields.amountMinor}
          onChange={(event) => setAmount(event.target.value)}
        />
        <SelectField
          label={t('currency')}
          name="currency"
          options={CURRENCIES.map((value) => ({ value, label: value }))}
          value={currency}
          error={fields.currency}
          onChange={(event) => setCurrency(event.target.value)}
        />
        <SelectField
          label={t('paidBy')}
          name="paidBy"
          options={people.map((value) => ({ value, label: nameOf(value) }))}
          value={paidBy}
          error={fields.paidBy}
          onChange={(event) => setPaidBy(event.target.value)}
        />
      </div>
      <fieldset className="space-y-1 text-sm">
        <legend className="field-label">{t('how')}</legend>
        {[false, true].map((value) => (
          <label key={String(value)} className="flex items-center gap-3 min-h-11 cursor-pointer">
            <input type="radio" name="how" checked={exact === value} onChange={() => setExact(value)} className="w-5 h-5 shrink-0 accent-[var(--rust)]" />
            {t(value ? 'exact' : 'equal')}
          </label>
        ))}
      </fieldset>
      <fieldset className="space-y-2 text-sm">
        <legend className="field-label">{t('people')}</legend>
        {people.map((id) => (
          <div key={id} className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <label className="flex flex-1 basis-40 min-w-0 items-center gap-3 min-h-11 cursor-pointer break-words">
              <input type="checkbox" checked={chosen.has(id)} onChange={() => toggle(id)} className="w-5 h-5 shrink-0 accent-[var(--rust)]" />
              {nameOf(id)}
            </label>
            {exact && chosen.has(id) && (
              <input
                className="field-input !w-36"
                aria-label={t('shareOf', { name: nameOf(id) })}
                inputMode="decimal"
                autoComplete="off"
                value={typed[id] ?? ''}
                onChange={(event) => setTyped({ ...typed, [id]: event.target.value })}
              />
            )}
          </div>
        ))}
        {exact && left !== null && (
          <p aria-live="polite" className="font-semibold tabular-nums text-[var(--night)]">
            {t(left < 0 ? 'over' : 'left', { amount: formatMoney(Math.abs(left), currency) })}
          </p>
        )}
      </fieldset>
      {/* Problems with the shares have no one input to stand beside. */}
      <FormError>{fields.split ?? error}</FormError>
      <input type="hidden" name="split" />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" busy={busy}>
          {t(cost ? 'save' : 'add')}
        </Button>
        <Button variant="outline" onClick={onClose} busy={busy}>
          {cancel}
        </Button>
      </div>
    </form>
  );
}
