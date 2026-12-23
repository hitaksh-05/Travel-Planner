import { pageQuery } from '@/lib/server/admin/schemas';
import { listUsers } from '@/lib/server/admin/users';
import { route } from '@/lib/server/http';

export const GET = route({ auth: 'admin', query: pageQuery }, ({ query }) => listUsers(query.page));
