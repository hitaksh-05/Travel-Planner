import { CatalogueTexts } from '@/components/texts/CatalogueTexts';
import { ExploreTexts } from '@/components/texts/ExploreTexts';
import { SavedPlaces } from './SavedPlaces';

export default function SavedTab() {
  return (
    <ExploreTexts>
      <CatalogueTexts>
        <SavedPlaces />
      </CatalogueTexts>
    </ExploreTexts>
  );
}
