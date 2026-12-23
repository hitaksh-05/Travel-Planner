import type { TabName } from './TripPage';

/** The address of a part of a trip, such as `tabPage(id, 'activities', { stop, day: '2' })`. */
export function tabPage(tripId: string, tab: TabName, more: Record<string, string> = {}): string {
  const query = new URLSearchParams({ ...(tab !== 'overview' && { tab }), ...more }).toString();
  return `/trips/${encodeURIComponent(tripId)}${query && `?${query}`}`;
}
