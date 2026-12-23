import { getCity } from '@/lib/server/catalogue/service';
import { route } from '@/lib/server/http';

export const GET = route({}, ({ params }) => getCity(params.key));
