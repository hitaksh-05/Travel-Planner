import { APIError } from 'better-auth/api';
import { headers as pageHeaders } from 'next/headers';
import { copyCookies, getAuth } from './betterAuth';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  emailConfirmed: boolean;
  role: 'user' | 'admin';
  currency: string;
  photoUrl: string | null;
}

/**
 * The logged-in user, or null. Pages call it without arguments. Routes pass
 * their request's headers and the reply's, which receive the renewed cookie;
 * pages cannot set cookies, so a session is only renewed through routes.
 */
export async function getSessionUser(request?: Headers, reply?: Headers): Promise<SessionUser | null> {
  try {
    const { headers, response } = await getAuth().api.getSession({
      headers: request ?? (await pageHeaders()),
      query: { disableRefresh: !reply },
      returnHeaders: true,
    });
    if (reply) copyCookies(headers, reply);
    if (!response) return null;
    const { id, name, email, emailVerified, role, currency, image } = response.user;
    return {
      id,
      name,
      email,
      emailConfirmed: emailVerified,
      role: role === 'admin' ? 'admin' : 'user',
      currency: currency ?? 'INR',
      photoUrl: image ?? null,
    };
  } catch (error) {
    // Logged out by another request at the same moment.
    if (error instanceof APIError && error.statusCode === 401) return null;
    throw error;
  }
}
