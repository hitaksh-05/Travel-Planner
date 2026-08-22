'use client';

import React, { useEffect, useRef } from 'react';
import { TripStop } from '@/types';
import { SEED_CITIES } from '@/lib/seedData';
import { MapPin, Navigation } from 'lucide-react';

interface TripMapProps {
  stops: TripStop[];
  height?: string;
}

export function TripMap({ stops, height = '400px' }: TripMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !mapContainerRef.current) return;
    let cancelled = false;
    const container = mapContainerRef.current;

    // Dynamically load Leaflet client-side
    import('leaflet').then((L) => {
      if (cancelled || !container) return;

      // Fix leaflet marker icon default path issue in bundlers
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
        iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
        shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
      });

      // Clean up previous map instance if re-rendering
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      container.replaceChildren();

      // Collect lat/lng coordinates for stops
      const stopCities = stops
        .map((s) => ({
          stop: s,
          city: SEED_CITIES.find((c) => c.id === s.cityId),
        }))
        .filter((item) => item.city !== undefined);

      if (stopCities.length === 0) {
        // Fallback default view (Europe view)
        const map = L.map(container).setView([48.8566, 2.3522], 4);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
        }).addTo(map);
        mapInstanceRef.current = map;
        return;
      }

      // Initialize map
      const centerLat = stopCities[0].city!.lat;
      const centerLng = stopCities[0].city!.lng;

      const map = L.map(container).setView([centerLat, centerLng], 5);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(map);

      const latLngs: [number, number][] = [];

      // Add markers
      stopCities.forEach(({ stop, city }, idx) => {
        if (!city) return;
        const coords: [number, number] = [city.lat, city.lng];
        latLngs.push(coords);

        const customMarkerIcon = L.divIcon({
          className: 'custom-leaflet-marker',
          html: `<div style="background-color: #F59E0B; color: white; width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 12px; border: 2px solid white; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3);">${idx + 1}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        const marker = L.marker(coords, { icon: customMarkerIcon }).addTo(map);
        marker.bindPopup(`
          <div style="font-family: sans-serif; padding: 4px;">
            <strong style="font-size: 14px; color: #171717;">Stop ${idx + 1}: ${city.name}</strong>
            <p style="margin: 4px 0 0 0; font-size: 12px; color: #737373;">${city.country} • ${stop.durationDays} days</p>
          </div>
        `);
      });

      // Draw dashed connecting travel polyline path
      if (latLngs.length > 1) {
        L.polyline(latLngs, {
          color: '#F59E0B',
          weight: 4,
          opacity: 0.8,
          dashArray: '8, 8',
        }).addTo(map);

        // Fit map bounds to show all stop markers
        const bounds = L.latLngBounds(latLngs);
        map.fitBounds(bounds, { padding: [40, 40] });
      }

      mapInstanceRef.current = map;
      if (cancelled) {
        map.remove();
        mapInstanceRef.current = null;
      }
    });

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      container.replaceChildren();
    };
  }, [stops]);

  return (
    <div className="relative w-full rounded-2xl overflow-hidden border border-stone-200 shadow-sm bg-stone-100">
      {/* Map Header Overlay */}
      <div className="absolute top-3 left-3 z-10 bg-white/90 backdrop-blur-md px-3 py-1.5 rounded-xl border border-stone-200 text-xs font-semibold text-stone-800 flex items-center gap-1.5 shadow-sm">
        <Navigation className="w-3.5 h-3.5 text-amber-500" />
        <span>Route Map ({stops.length} Cities)</span>
      </div>

      {/* Map Canvas */}
      <div ref={mapContainerRef} style={{ height }} className="w-full z-0" />
    </div>
  );
}
