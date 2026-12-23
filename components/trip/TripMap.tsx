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
  const container = useRef<HTMLDivElement>(null);
  // As text, so that the map is only made anew when a city changes.
  const drawn = JSON.stringify(placesOf(stops));

  useEffect(() => {
    const places = JSON.parse(drawn) as Place[];
    const map = L.map(container.current!, {
      // Leaflet would go on with it after the map is gone, and fail.
      zoomAnimation: false,
      // Someone who scrolls down the page does not want to end up in the map.
      scrollWheelZoom: false,
    });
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
    const showRoute = () => map.fitBounds(L.latLngBounds(route), { padding: [40, 40], maxZoom: 10, animate: false });
    showRoute();
    // The page may still be taking shape now, or change it when a phone is turned.
    const resizing = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      showRoute();
    });
    resizing.observe(container.current!);
    L.polyline(route, { color: '#A35839', weight: 3, dashArray: '6 6', interactive: false }).addTo(map);
    for (const { name, at, numbers } of places) {
      const label = numbers.join(', ');
      const icon = L.divIcon({ className: 'map-marker', html: label, iconSize: [Math.max(32, 16 + 8 * label.length), 32] });
      // As an element: Leaflet would read a string as HTML.
      const popup = document.createElement('strong');
      popup.textContent = `${label}. ${name}`;
      const marker = L.marker(at, { icon, title: popup.textContent }).addTo(map).bindPopup(popup);
      // Otherwise screen readers would only read the number.
      marker.getElement()?.setAttribute('aria-label', popup.textContent);
    }
    return () => {
      resizing.disconnect();
      map.remove();
    };
  }, [drawn, credit]);

  // `isolate` keeps the high layers of the map below the header of the page.
  return (
    <div className="isolate rounded-2xl overflow-hidden border border-[var(--border-subtle)]">
      <div ref={container} role="region" aria-label={t('label')} className="h-[min(28rem,60vh)]" />
    </div>
  );
}
