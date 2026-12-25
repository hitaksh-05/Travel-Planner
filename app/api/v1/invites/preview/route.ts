import { previewInvite } from '@/lib/server/group/invites';
import { inviteToken } from '@/lib/server/group/schemas';
import { route } from '@/lib/server/http';

// A POST, so that the token is in no address that could be logged.
export const POST = route({ auth: 'user', body: inviteToken }, ({ user, body }) => previewInvite(user.id, body.token));
