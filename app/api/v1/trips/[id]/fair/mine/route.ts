import { answer } from '@/lib/server/fair/schemas';
import { removeAnswer, setAnswer } from '@/lib/server/fair/service';
import { route } from '@/lib/server/http';

export const PUT = route({ auth: 'user', body: answer }, ({ user, params, body }) => setAnswer(user.id, params.id, body));
export const DELETE = route({ auth: 'user' }, ({ user, params }) => removeAnswer(user.id, params.id));
