import { listIdeas, suggestIdea } from '@/lib/server/group/ideas';
import { newIdea } from '@/lib/server/group/schemas';
import { route } from '@/lib/server/http';

export const GET = route({ auth: 'user' }, ({ user, params }) => listIdeas(user.id, params.id));

export const POST = route({ auth: 'user', body: newIdea }, ({ user, params, body }) =>
  suggestIdea(user.id, params.id, body),
);
