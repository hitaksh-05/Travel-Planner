import { activitySearch, listActivities } from '@/lib/server/catalogue/service';
import { route } from '@/lib/server/http';

export const GET = route({ query: activitySearch }, ({ params, query }) => listActivities(params.key, query));
