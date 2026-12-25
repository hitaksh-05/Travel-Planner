import { removeIdea } from '@/lib/server/group/ideas';
import { route } from '@/lib/server/http';

export const DELETE = route({ auth: 'user' }, ({ user, params }) => removeIdea(user.id, params.id, params.ideaId));
