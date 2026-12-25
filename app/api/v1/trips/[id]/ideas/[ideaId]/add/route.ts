import { addIdeaToPlan } from '@/lib/server/group/ideas';
import { ideaUse } from '@/lib/server/group/schemas';
import { route } from '@/lib/server/http';

export const POST = route({ auth: 'user', body: ideaUse }, ({ user, params, body }) =>
  addIdeaToPlan(user.id, params.id, params.ideaId, body),
);
