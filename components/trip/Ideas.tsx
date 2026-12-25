import { Plus, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useWhereIs } from '@/components/catalogue/useWhereIs';
import { Button } from '@/components/ui/Button';
import { FormError, WhenLoaded } from '@/components/ui/Feedback';
import { SelectField, TextField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { useStatus } from '@/components/ui/Status';
import { canEdit } from '@/lib/client/access';
import { problemText } from '@/lib/client/errorText';
import { useCities, useCityActivities } from '@/lib/client/queries';
import { useForm } from '@/lib/client/useForm';
import { useTripPart } from '@/lib/client/useTripPart';
import type { TripIdea, TripView, Vote } from '@/lib/domain/types';
import type { TabProps } from './TripPage';

const nameOf = ({ name, city }: TripIdea) => name ?? city.name;
type Suggest = (body: { cityKey: string; activityKey?: string; name?: string; note?: string }, name: string) => Promise<void>;

/** What members would like to do. Everyone votes, and who can edit adds the winners to the plan. */
export function Ideas({ trip, edit }: TabProps) {
  const t = useTranslations('group.ideas');
  const showStatus = useStatus();
  const { loaded, change, reload } = useTripPart<TripIdea[]>(trip, 'ideas', trip.memberCount > 1);
  const [suggesting, setSuggesting] = useState(false);

  const attempt = async (work: Promise<unknown>, done?: string) => {
    try {
      await work;
      if (done) showStatus(done);
    } catch (error) {
      showStatus(problemText(error), 'error');
    }
  };
  const suggest: Suggest = async (body, name) => {
    await change('POST', '/ideas', body);
    setSuggesting(false);
    showStatus(t('suggested', { name }));
  };
  const add = async (idea: TripIdea) => {
    if (edit.adding) return;
    const name = nameOf(idea);
    const stopId = trip.stops.find(({ city }) => city.key === idea.city.key)?.id;
    const result = await edit.run({
      method: 'POST',
      path: `/ideas/${idea.id}/add`,
      body: idea.name === null ? { nights: 1 } : { stopId },
      text: t('edit', { name }),
    });
    reload();
    if (result === 'saved') showStatus(t(idea.name === null ? 'addedTown' : 'added', { name }));
  };
  return (
    <Panel title={t('title')}>
      <p className="text-sm text-[var(--text-muted)]">{t('text')}</p>
      <WhenLoaded of={loaded}>
        {(ideas) =>
          ideas.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">{t('none')}</p>
          ) : (
            <ul aria-label={t('title')} className="space-y-3">
              {ideas.map((idea) => (
                <Row
                  key={idea.id}
                  trip={trip}
                  idea={idea}
                  vote={(vote) => void attempt(change('PUT', `/ideas/${idea.id}/vote`, { vote }))}
                  remove={() => void attempt(change('DELETE', `/ideas/${idea.id}`), t('removed'))}
                  add={() => void add(idea)}
                  adding={edit.adding}
                />
              ))}
            </ul>
          )
        }
      </WhenLoaded>
      {suggesting ? (
        <SuggestForm trip={trip} suggest={suggest} onClose={() => setSuggesting(false)} />
      ) : (
        <Button onClick={() => setSuggesting(true)}>
          <Plus className="w-4 h-4" aria-hidden /> {t('suggest')}
        </Button>
      )}
    </Panel>
  );
}

interface RowProps {
  trip: TripView;
  idea: TripIdea;
  /** Null takes it back. */
  vote(vote: Vote | null): void;
  remove(): void;
  add(): void;
  adding: boolean;
}

function Row({ trip, idea, vote, remove, add, adding }: RowProps) {
  const whereIs = useWhereIs();
  const t = useTranslations('group.ideas');
  const { city, note, suggestedBy, removable, yes, no } = idea;
  const name = nameOf(idea);
  const isTown = idea.name === null;
  const hasPlace = isTown || trip.stops.some((stop) => stop.city.key === city.key);
  const choice = (value: Vote) => {
    const Icon = value === 'yes' ? ThumbsUp : ThumbsDown;
    const isChosen = idea.vote === value;
    return (
      <button
        type="button"
        aria-pressed={isChosen}
        aria-label={t(value === 'yes' ? 'voteFor' : 'voteAgainst', { name })}
        onClick={() => vote(isChosen ? null : value)}
        className="inline-flex items-center gap-1.5 px-3 min-h-11 rounded-xl font-semibold border border-[var(--border)] bg-white text-[var(--deep-forest)] aria-pressed:bg-[var(--deep-forest)] aria-pressed:text-[var(--warm-ivory)]"
      >
        <Icon className="w-4 h-4" aria-hidden /> {t(value)}
      </button>
    );
  };
  return (
    <li className="p-4 rounded-2xl space-y-3 text-sm bg-[var(--ivory-dim)]">
      <div className="space-y-1">
        <h3 dir="auto" className="font-display text-lg font-bold break-words text-[var(--deep-forest)]">{name}</h3>
        <p className="text-xs text-[var(--text-muted)]">
          {isTown ? t('town', { country: whereIs(city) }) : t('inCity', { city: city.name })} ·{' '}
          {suggestedBy === null ? t('byNobody') : t('by', { name: suggestedBy })}
        </p>
        {note && <p dir="auto" className="whitespace-pre-wrap break-words text-[var(--text-secondary)]">{note}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {choice('yes')}
        {choice('no')}
        <span className="px-1 text-[var(--text-secondary)]">{t('votes', { yes, no })}</span>
        <div className="flex items-center gap-2 ml-auto">
          {canEdit(trip) && hasPlace && (
            <Button variant="outline" aria-label={t('addOne', { name })} busy={adding} onClick={add}>
              {t('add')}
            </Button>
          )}
          {removable && (
            <button type="button" className="icon-button !m-0 text-[var(--terracotta-dim)]" aria-label={t('remove', { name })} onClick={remove}>
              <Trash2 className="w-4 h-4" aria-hidden />
            </button>
          )}
        </div>
      </div>
      {canEdit(trip) && !hasPlace && <p className="text-xs text-[var(--text-muted)]">{t('needsCity', { city: city.name })}</p>}
    </li>
  );
}

function SuggestForm({ trip, suggest, onClose }: { trip: TripView; suggest: Suggest; onClose(): void }) {
  const t = useTranslations('group.ideas');
  const common = useTranslations('common');
  const towns = [...new Map(trip.stops.map(({ city }) => [city.key, city])).values()];
  // An activity needs a town of the route.
  const [chosen, setKind] = useState<'activity' | 'city'>('activity');
  const kind = towns.length > 0 ? chosen : 'city';
  return (
    <div className="p-4 rounded-2xl space-y-4 bg-[var(--ivory-dim)]">
      {towns.length > 0 && (
        <SelectField
          label={t('kind')}
          options={(['activity', 'city'] as const).map((value) => ({ value, label: t(`kinds.${value}`) }))}
          value={kind}
          onChange={(event) => setKind(event.target.value as typeof chosen)}
        />
      )}
      {kind === 'activity' ? <SuggestActivity towns={towns} suggest={suggest} /> : <SuggestTown suggest={suggest} />}
      <Button variant="outline" onClick={onClose}>
        {common('cancel')}
      </Button>
    </div>
  );
}

function SuggestActivity({ towns, suggest }: { towns: TripView['stops'][number]['city'][]; suggest: Suggest }) {
  const t = useTranslations('group.ideas');
  const listId = useId();
  const [cityKey, setCityKey] = useState(towns[0].key);
  // The town may have left the route meanwhile.
  const town = towns.find(({ key }) => key === cityKey) ?? towns[0];
  const listed = useCityActivities(town.key).data ?? [];
  const { onSubmit, busy, error, fields } = useForm(async (values) => {
    const name = String(values.get('name')).trim();
    const known = listed.find((each) => each.name === name);
    const what = known ? { activityKey: known.key } : { name };
    await suggest({ cityKey: town.key, ...what, note: String(values.get('note')) }, name);
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <SelectField
          label={t('city')}
          options={towns.map(({ key, name }) => ({ value: key, label: name }))}
          value={town.key}
          onChange={(event) => setCityKey(event.target.value)}
        />
        <TextField label={t('name')} name="name" required maxLength={120} autoComplete="off" list={listId} error={fields.name} />
      </div>
      <datalist id={listId}>
        {listed.map(({ key, name }) => (
          <option key={key} value={name} />
        ))}
      </datalist>
      <TextField label={t('note')} name="note" maxLength={500} autoComplete="off" error={fields.note} />
      <FormError>{error}</FormError>
      <Button type="submit" busy={busy}>
        {t('submit')}
      </Button>
    </form>
  );
}

const SHOWN_TOWNS = 6;

function SuggestTown({ suggest }: { suggest: Suggest }) {
  const whereIs = useWhereIs();
  const t = useTranslations('group.ideas');
  const showStatus = useStatus();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const cities = useCities({ q });
  const choose = async (cityKey: string, name: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await suggest({ cityKey }, name);
    } catch (error) {
      showStatus(problemText(error), 'error');
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      <TextField label={t('search')} hint={t('searchHint')} type="search" maxLength={100} value={q} onChange={(event) => setQ(event.target.value)} />
      {q.trim() !== '' && (
        <WhenLoaded of={cities}>
          {(found) =>
            found.length === 0 ? (
              <p role="status" className="field-hint">{t('noTown')}</p>
            ) : (
              <ul className="space-y-2">
                {found.slice(0, SHOWN_TOWNS).map((city) => (
                  <li key={city.key}>
                    <button
                      type="button"
                      aria-label={t('suggestTown', { name: `${city.name}, ${whereIs(city)}` })}
                      aria-disabled={busy || undefined}
                      onClick={() => void choose(city.key, city.name)}
                      className="w-full min-h-11 px-4 py-2 rounded-xl text-left text-sm bg-white border border-[var(--border-subtle)] hover:border-[var(--terracotta)]"
                    >
                      <span className="font-semibold text-[var(--deep-forest)]">{city.name}</span>{' '}
                      <span className="text-xs text-[var(--text-muted)]">{whereIs(city)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )
          }
        </WhenLoaded>
      )}
    </div>
  );
}
