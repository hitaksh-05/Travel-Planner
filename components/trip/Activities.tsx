import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { PlacesNote } from '@/components/catalogue/PlacesNote';
import { buttonClass } from '@/components/ui/Button';
import { EmptyState, WhenLoaded } from '@/components/ui/Feedback';
import { SelectField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { useCityPlaces } from '@/lib/client/queries';
import { useFilters } from '@/lib/client/useFilters';
import { hasTyped } from '@/lib/client/useTyped';
import type { StopView } from '@/lib/domain/types';
import { useDayOptions, dayValue, readDay } from './days';
import { ListedActivities } from './ListedActivities';
import { OwnActivity, ownDraft } from './OwnActivity';
import { tabPage } from './tabPage';
import type { TabProps } from './TripPage';

/** What every part of the picker needs to add something. */
export interface PickerProps extends TabProps {
  stop: StopView;
  /** The day to add to. */
  day: number | null;
}

/** Adds activities to a day of a city. The address says which, so that a day can link here. */
export function Activities(props: TabProps) {
  const { trip } = props;
  const t = useTranslations('trip.pick');
  const dayOptions = useDayOptions(trip);
  const [chosen, choose] = useFilters({ tab: '', stop: '', day: '' });
  const stop = trip.stops.find(({ id }) => id === chosen.stop) ?? trip.stops[0];
  if (!stop) {
    return (
      <EmptyState title={t('noCities')}>
        <Link href={tabPage(trip.id, 'destinations')} className={buttonClass('primary')}>
          {t('addCities')}
        </Link>
      </EmptyState>
    );
  }
  const day = readDay(stop, chosen.day);
  return (
    <div className="space-y-8">
      <Panel title={t('where')}>
        <div className="grid sm:grid-cols-2 gap-4">
          <SelectField
            label={t('city')}
            // The same city can be on the route twice, so each has its place in front.
            options={trip.stops.map(({ id, city }, i) => ({ value: id, label: `${i + 1}. ${city.name}` }))}
            value={stop.id}
            onChange={(event) => choose({ stop: event.target.value, day: '' })}
          />
          <SelectField
            label={t('day')}
            options={dayOptions(stop)}
            value={dayValue(day)}
            onChange={(event) => choose({ stop: stop.id, day: event.target.value })}
          />
        </div>
      </Panel>
      <Choices key={stop.id} {...props} stop={stop} day={day} />
    </div>
  );
}

function Choices(props: PickerProps) {
  const { me, stop } = props;
  const { status, ...listed } = useCityPlaces(stop.city.key);
  // Typed before the login ended, so not to be missed, whatever becomes of the list.
  const typed = hasTyped(me.id, ownDraft(stop.id));
  const own = <OwnActivity {...props} first={listed.data?.length === 0 && status !== 'looking'} startsOpen={typed} />;
  return (
    <>
      {own}
      <WhenLoaded of={listed}>
        {(activities) => (
          <>
            {activities.length > 0 && <ListedActivities {...props} activities={activities} />}
            <PlacesNote status={status} />
          </>
        )}
      </WhenLoaded>
    </>
  );
}
