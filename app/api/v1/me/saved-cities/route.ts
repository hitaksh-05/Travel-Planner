import { route } from '@/lib/server/http';
import { findSavedCities } from '@/lib/server/profile/queries';

export const GET = route({ auth: 'user' }, ({ user }) => findSavedCities(user.id));
