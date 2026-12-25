import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import type { StopView } from '@/lib/domain/types';

/** Put into the page when it is built. Another provider must also use data from OpenStreetMap, which is credited. */
const TILES = process.env.NEXT_PUBLIC_MAP_TILES_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

interface Place {
  name: string;
  at: L.LatLngTuple;
  /** Its places in the route. More than one if the route comes back to it. */
  numbers: number[];
}

/** A planned activity whose position is known. */
interface Spot {
  name: string;
  at: L.LatLngTuple;
}

export const spotsOf = ({ activities }: StopView): Spot[] =>
  activities.flatMap(({ name, lat, lng }) => (lat === null || lng === null ? [] : [{ name, at: [lat, lng] }]));

function placesOf(stops: StopView[]): Place[] {
  const places = new Map<string, Place>();
  for (const [i, { city }] of stops.entries()) {
    const place = places.get(city.key) ?? { name: city.name, at: [city.lat, city.lng], numbers: [] };
    place.numbers.push(i + 1);
    places.set(city.key, place);
  }
  return [...places.values()];
}

/** Only for the browser, because Leaflet needs a window as soon as it is loaded. */
export function TripMap({ stops }: { stops: StopView[] }) {
  const t = useTranslations('trip.map');
  const credit = `<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">${t('credit')}</a>`;
  const zoomIn = t('zoomIn');
  const zoomOut = t('zoomOut');
  const container = useRef<HTMLDivElement>(null);
  // As text, so that the map is only made anew when something on it changes.
  const drawn = JSON.stringify({ places: placesOf(stops), spots: stops.flatMap(spotsOf) });

  useEffect(() => {
    const { places, spots } = JSON.parse(drawn) as { places: Place[]; spots: Spot[] };
    const map = L.map(container.current!, {
      // Leaflet would go on with it after the map is gone, and fail.
      zoomAnimation: false,
      // Someone who scrolls down the page does not want to end up in the map.
      scrollWheelZoom: false,
      // Made below, with names in the language of the page.
      zoomControl: false,
    });
    L.control.zoom({ zoomInTitle: zoomIn, zoomOutTitle: zoomOut }).addTo(map);
    map.attributionControl.setPrefix(false);
    L.tileLayer(TILES, {
      attribution: credit,
      maxZoom: 19,
      // OpenStreetMap refuses requests that do not name the site. The page stays private.
      referrerPolicy: 'strict-origin',
    }).addTo(map);

    const route = places
      .flatMap(({ at, numbers }) => numbers.map((number) => ({ at, number })))
      .sort((a, b) => a.number - b.number)
      .map(({ at }) => at);
    const bounds = L.latLngBounds([...route, ...spots.map(({ at }) => at)]);
    // Closer for places within a city than for a city alone.
    const maxZoom = spots.length > 0 ? 14 : 10;
    const showRoute = () => map.fitBounds(bounds, { padding: [40, 40], maxZoom, animate: false });
    showRoute();
    // The page may still be taking shape now, or change it when a phone is turned.
    const resizing = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      showRoute();
    });
    resizing.observe(container.current!);
    L.polyline(route, { color: '#9C4610', weight: 3, dashArray: '6 6', interactive: false }).addTo(map);
    const addMarker = (name: string, at: L.LatLngTuple, icon: L.DivIcon, zIndexOffset = 0) => {
      // As an element: Leaflet would read a string as HTML.
      const popup = document.createElement('strong');
      popup.textContent = name;
      const marker = L.marker(at, { icon, title: name, zIndexOffset }).addTo(map).bindPopup(popup);
      // Otherwise screen readers would only read the number, or nothing.
      marker.getElement()?.setAttribute('aria-label', name);
    };
    for (const { name, at, numbers } of places) {
      const label = numbers.join(', ');
      const icon = L.divIcon({ className: 'map-marker', html: label, iconSize: [Math.max(32, 16 + 8 * label.length), 32] });
      addMarker(`${label}. ${name}`, at, icon, 1_000);
    }
    for (const { name, at } of spots) addMarker(name, at, L.divIcon({ className: 'map-place', iconSize: [24, 24] }));
    return () => {
      resizing.disconnect();
      map.remove();
    };
  }, [drawn, credit, zoomIn, zoomOut]);

  // `isolate` keeps the high layers of the map below the header of the page.
  return (
    <div className="isolate rounded-2xl overflow-hidden border border-[var(--border-subtle)]">
      <div ref={container} role="region" aria-label={t('label')} className="h-[min(28rem,60vh)]" />
    </div>
  );
}
