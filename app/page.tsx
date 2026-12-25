import { Cursor } from '@/components/landing/Cursor';
import { DESTINATIONS, HERO_CITIES, POPULAR } from '@/components/landing/data';
import { Depth } from '@/components/landing/Depth';
import { Popular } from '@/components/landing/Popular';
import { SearchBar } from '@/components/landing/SearchBar';
import { Budget, DayPlan, DEMO_PAGE, Globe, Journey, Share, StartNow } from '@/components/landing/sections';
import { Showcase } from '@/components/landing/Showcase';
import { Texts } from '@/components/texts/Texts';
import './landing.css';

export default function LandingPage() {
  return (
    <Texts of={['landing']}>
      <Depth />
      <Cursor />
      <Showcase cities={HERO_CITIES} demo={DEMO_PAGE}>
        <SearchBar destinations={DESTINATIONS} />
      </Showcase>
      <Popular cities={POPULAR} />
      <Globe />
      <Journey />
      <Budget />
      <DayPlan />
      <Share />
      <StartNow />
    </Texts>
  );
}
