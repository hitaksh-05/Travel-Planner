import { voteOnIdea } from '@/lib/server/group/ideas';
import { vote } from '@/lib/server/group/schemas';
import { route } from '@/lib/server/http';

export const PUT = route({ auth: 'user', body: vote }, ({ user, params, body }) =>
  voteOnIdea(user.id, params.id, params.ideaId, body.vote),
);
