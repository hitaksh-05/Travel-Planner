export interface DaysStop {
  cityKey: string;
  nights: number;
  /** Indexes of the days spent there. */
  days: number[];
}

/**
 * Makes consecutive days in one city a stop. A day is followed by a night,
 * except the last one, so the last stop has one night fewer than days.
 */
export function stopsFromDays(days: { cityKey: string }[]): DaysStop[] {
  const stops: DaysStop[] = [];
  days.forEach(({ cityKey }, i) => {
    let stop = stops.at(-1);
    if (stop?.cityKey !== cityKey) stops.push((stop = { cityKey, nights: 0, days: [] }));
    stop.days.push(i);
    if (i < days.length - 1) stop.nights += 1;
  });
  return stops;
}
