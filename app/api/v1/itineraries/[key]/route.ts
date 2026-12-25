import { route } from '@/lib/server/http';
import { getItinerary } from '@/lib/server/itineraries/service';

export const GET = route({}, ({ params }) => getItinerary(params.key));
