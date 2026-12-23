import { route } from '@/lib/server/http';
import { itinerarySearch } from '@/lib/server/itineraries/schemas';
import { listItineraries } from '@/lib/server/itineraries/service';

export const GET = route({ query: itinerarySearch }, ({ query }) => listItineraries(query));
