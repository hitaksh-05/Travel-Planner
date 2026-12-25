import { getOverview } from '@/lib/server/admin/overview';
import { route } from '@/lib/server/http';

export const GET = route({ auth: 'admin' }, () => getOverview());
