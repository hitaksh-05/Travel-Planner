import { ExternalLink, Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useWhereIs } from '@/components/catalogue/useWhereIs';
import { Button } from '@/components/ui/Button';
import { FormError, WhenLoaded } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { useStatus } from '@/components/ui/Status';
import { canEdit } from '@/lib/client/access';
import { ApiError } from '@/lib/client/api';
import { problemText } from '@/lib/client/errorText';
import { moneyInput, parseMoneyInput } from '@/lib/client/format';
import { useCities } from '@/lib/client/queries';
import { useFormats } from '@/lib/client/useFormats';
import { FieldProblem, useForm } from '@/lib/client/useForm';
import { useTripPart, type TripPart } from '@/lib/client/useTripPart';
import { travelLink } from '@/lib/domain/booking';
import { nightsBetween } from '@/lib/domain/dates';
import { ANSWERS_NEEDED, MAX_DAYS, MAX_WISHES, WISHES, type Wish } from '@/lib/domain/fair';
import type { CitySummary, FairPlace, FairRound, FairView, TripIdea, TripView } from '@/lib/domain/types';

interface FairProps {
  trip: TripView;
  fair: FairView;
  part: TripPart<FairView>;
}

/** Each says privately what they can spend and wish for; the places suit the whole group. */
export function Fair({ trip }: { trip: TripView }) {
  const t = useTranslations('group.fair');
  const part = useTripPart<FairView>(trip, 'fair', trip.memberCount > 1 ? 'calm' : false);
  return (
    <Panel title={t('title')}>
      <p className="flex gap-2 text-sm text-[var(--text-secondary)]">
        <Lock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
        <span>{t('text')}</span>
      </p>
      <WhenLoaded of={part.loaded}>
        {(fair) => (
          <div className="space-y-6">
            <Basics trip={trip} fair={fair} part={part} />
            <Mine key={JSON.stringify(fair.mine)} trip={trip} fair={fair} part={part} />
            <Round trip={trip} fair={fair} part={part} />
          </div>
        )}
      </WhenLoaded>
    </Panel>
  );
}

const SHOWN_TOWNS = 5;

function Basics({ trip, fair, part }: FairProps) {
  const t = useTranslations('group.fair.basics');
  const whereIs = useWhereIs();
  const showStatus = useStatus();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<CitySummary | null>(null);
  const cities = useCities({ q });
  const start = picked ?? fair.start;
  const [days, setDays] = useState(String(fair.days ?? Math.min(nightsBetween(trip.startDate, trip.endDate) + 1, MAX_DAYS)));
  const { onSubmit, busy, error, fields } = useForm(async () => {
    if (!start) throw new FieldProblem({ startKey: t('none') });
    await part.change('PUT', '/fair/basics', { startKey: start.key, days: Number(days) });
    showStatus(t('saved'));
  });
  const shown = fair.start && fair.days !== null && t('shown', { town: fair.start.name, days: fair.days });
  if (!canEdit(trip)) return <p className="text-sm text-[var(--text-secondary)]">{shown || t('none')}</p>;
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {shown && <p className="text-sm font-semibold text-[var(--night)]">{shown}</p>}
      <TextField label={t('search')} type="search" maxLength={100} value={q} error={fields.startKey} onChange={(event) => setQ(event.target.value)} />
      {q.trim() !== '' && (
        <WhenLoaded of={cities}>
          {(found) => (
            <ul className="space-y-2">
              {found.slice(0, SHOWN_TOWNS).map((city) => (
                <li key={city.key}>
                  <button
                    type="button"
                    aria-label={t('startFrom', { name: `${city.name}, ${whereIs(city)}` })}
                    onClick={() => {
                      setPicked(city);
                      setQ('');
                    }}
                    className="w-full min-h-11 px-4 py-2 rounded-xl text-left text-sm bg-white border border-[var(--border-subtle)] hover:border-[var(--rust)]"
                  >
                    <span className="font-semibold text-[var(--night)]">{city.name}</span>{' '}
                    <span className="text-xs text-[var(--text-muted)]">{whereIs(city)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </WhenLoaded>
      )}
      {start && (
        <p className="text-sm text-[var(--text-secondary)]">{t('start', { name: start.name })}</p>
      )}
      <div className="max-w-32">
        <TextField
          label={t('days')}
          type="number"
          name="days"
          min={1}
          max={MAX_DAYS}
          required
          value={days}
          error={fields.days}
          onChange={(event) => setDays(event.target.value)}
        />
      </div>
      <FormError>{error}</FormError>
      <Button type="submit" variant="outline" busy={busy}>
        {t('save')}
      </Button>
    </form>
  );
}

function Mine({ trip, fair, part }: FairProps) {
  const t = useTranslations('group.fair.mine');
  const wishName = useTranslations('group.fair.wishes');
  const showStatus = useStatus();
  const { mine } = fair;
  // Theirs stays in the currency it was typed in, whatever the trip uses now.
  const currency = mine?.currency ?? trip.currency;
  const [chosen, setChosen] = useState<Wish[]>(mine?.wishes ?? []);
  const { onSubmit, busy, error, fields } = useForm(async (values) => {
    const budgetMinor = parseMoneyInput(String(values.get('budgetMinor')), currency);
    if (budgetMinor === null || budgetMinor === 0) throw new FieldProblem({ budgetMinor: t('wrong') });
    const members = fair.group.map(({ id }) => id);
    await part.change('PUT', '/fair/mine', { budgetMinor, currency, wishes: chosen, members });
    showStatus(t('saved'));
  });
  const toggle = (wish: Wish) =>
    setChosen(chosen.includes(wish) ? chosen.filter((each) => each !== wish) : [...chosen, wish]);
  const remove = async () => {
    try {
      await part.change('DELETE', '/fair/mine');
      showStatus(t('removed'));
    } catch (error) {
      showStatus(problemText(error), 'error');
    }
  };
  return (
    <form onSubmit={onSubmit} className="p-4 rounded-2xl space-y-4 bg-[var(--peach-dim)]">
      <div className="max-w-sm">
        <TextField
          label={t('budget', { currency })}
          hint={t('hint')}
          name="budgetMinor"
          inputMode="decimal"
          autoComplete="off"
          defaultValue={mine ? moneyInput(mine.budgetMinor, currency) : ''}
          error={fields.budgetMinor}
        />
      </div>
      <fieldset>
        <legend className="field-label">{t('wishes')}</legend>
        <p className="field-hint">{t('wishesHint')}</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-3">
          {WISHES.map((wish) => (
            <label key={wish} className="flex items-center gap-2 min-h-11 text-sm text-[var(--night)]">
              <input
                type="checkbox"
                checked={chosen.includes(wish)}
                disabled={!chosen.includes(wish) && chosen.length >= MAX_WISHES}
                onChange={() => toggle(wish)}
                className="w-5 h-5 shrink-0 accent-[var(--rust)]"
              />
              {wishName(wish)}
            </label>
          ))}
        </div>
      </fieldset>
      {fair.group.length > 0 && (
        <div className="text-sm text-[var(--night)]">
          <p className="field-label" id="fair-group">{t('group')}</p>
          <ul aria-labelledby="fair-group" className="flex flex-wrap gap-2">
            {fair.group.map(({ id, name, friend }) => (
              <li key={id} dir="auto" className="px-3 py-1 rounded-full bg-white break-words">
                {friend ? name : t('notFriend', { name })}
              </li>
            ))}
          </ul>
          <p className="field-hint">{t('groupHint')}</p>
        </div>
      )}
      {fair.paused && <p role="alert" className="text-sm font-semibold text-[var(--rust-deep)]">{t('paused')}</p>}
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy}>
          {t('save')}
        </Button>
        {mine && (
          <Button variant="outline" onClick={() => void remove()}>
            {t('remove')}
          </Button>
        )}
      </div>
      {fair.waiting && <p className="text-sm font-semibold text-[var(--night)]">{t('waiting')}</p>}
    </form>
  );
}

function Round({ trip, fair, part }: FairProps) {
  const t = useTranslations('group.fair.round');
  const showStatus = useStatus();
  const [busy, setBusy] = useState(false);
  const ideas = useTripPart<TripIdea[]>(trip, 'ideas', false);
  const inIdeas = new Set((ideas.loaded.data ?? []).filter(({ name }) => name === null).map(({ city }) => city.key));
  const suggest = async () => {
    setBusy(true);
    try {
      await part.change('POST', '/fair/rounds');
    } catch (error) {
      showStatus(error instanceof ApiError && error.code === 'RATE_LIMITED' ? t('dayLimit') : problemText(error), 'error');
    }
    setBusy(false);
  };
  const vote = async ({ key }: FairPlace) => {
    try {
      await ideas.change('POST', '/ideas', { cityKey: key });
      showStatus(t('voted'));
    } catch (error) {
      showStatus(problemText(error), 'error');
    }
  };
  const ready = fair.start !== null && fair.answered >= ANSWERS_NEEDED;
  return (
    <div className="space-y-3">
      <p className="text-sm text-[var(--text-secondary)]">{t('answered', { count: fair.answered })}</p>
      <div className="space-y-1">
        <Button busy={busy} disabled={!ready} onClick={() => void suggest()}>
          {t('suggest')}
        </Button>
        <p className="field-hint">{t('limit')}</p>
      </div>
      {fair.round && <Places round={fair.round} inIdeas={inIdeas} vote={(place) => void vote(place)} />}
    </div>
  );
}

function Places({ round, inIdeas, vote }: { round: FairRound; inIdeas: Set<string>; vote(place: FairPlace): void }) {
  const t = useTranslations('group.fair.round');
  const whereIs = useWhereIs();
  const { formatMoney, countryName } = useFormats();
  if (round.places.length === 0) return <p className="text-sm font-semibold text-[var(--night)]">{t('nothing')}</p>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-[var(--text-muted)]">
        {t('forDays', { town: round.startName, days: round.days })}. {t('estimate')}
      </p>
      {round.busFares && (
        <p className="text-sm text-[var(--text-muted)]">
          {round.busFares.state ? t('busState', { state: round.busFares.state }) : t('busTypical')}
        </p>
      )}
      <ul aria-label={t('list')} className="space-y-3">
        {round.places.map((place) => {
          const link = travelLink('train', { name: round.startName, countryName: '' }, {
            name: place.name,
            countryName: countryName(place.countryCode, place.countryName),
          }, '');
          return (
            <li key={place.key} className="p-4 rounded-2xl space-y-2 text-sm bg-[var(--peach-dim)]">
              <h3 dir="auto" className="font-display text-lg font-bold break-words text-[var(--night)]">{place.name}</h3>
              <p className="text-xs text-[var(--text-muted)]">
                {whereIs(place)} · {t('distance', { km: place.km })}
              </p>
              <p className="font-semibold tabular-nums text-[var(--night)]">
                {t('cost', { low: formatMoney(place.lowMinor, round.currency), high: formatMoney(place.highMinor, round.currency) })}
              </p>
              <p className="text-[var(--text-secondary)]">
                {place.matched === null ? t('unchecked') : t('matched', { count: place.matched })}
              </p>
              {place.abroad && <p className="text-[var(--text-secondary)]">{t('abroad')}</p>}
              {place.aboveMine && <p className="font-semibold text-[var(--rust-deep)]">{t('above')}</p>}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <a href={link.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 min-h-11 font-semibold underline text-[var(--night)]">
                  {t('check', { site: link.site })} <ExternalLink className="w-4 h-4" aria-hidden />
                </a>
                <Button
                  variant="outline"
                  aria-label={t('voteOne', { name: place.name })}
                  disabled={inIdeas.has(place.key)}
                  onClick={() => vote(place)}
                >
                  {t('vote')}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
