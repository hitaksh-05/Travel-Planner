import { Destinations, type Destination } from '@/components/landing/Destinations';
import { Budget, DayPlan, Hero, Journey, Share, StartNow } from '@/components/landing/sections';
import { CITIES } from '@/lib/data/cities';
import { Texts } from '@/components/texts/Texts';

const degrees = (value: number, [positive, negative]: string) =>
  `${Math.abs(value).toFixed(1)}°${value < 0 ? negative : positive}`;

const FEATURED = (['rome', 'tokyo', 'paris'] as const).map((key): Destination => {
  const { name, countryName, countryCode, imageUrl, lat, lng } = CITIES.find((city) => city.key === key)!;
  return { key, name, countryName, countryCode, imageUrl, lat: degrees(lat, 'NS'), lng: degrees(lng, 'EW') };
});

export default function LandingPage() {
  return (
    <Texts of={['landing']}>
      <Hero />
      <Destinations destinations={FEATURED} />
      <Journey />
      <Budget />
      <DayPlan />
      <Share />
      <StartNow />
    </Texts>
  );
}
