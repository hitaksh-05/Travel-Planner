export interface SessionUser {
  id: string;
  name: string;
  email: string;
  emailConfirmed: boolean;
  role: 'user' | 'admin';
  currency: string;
  photoUrl: string | null;
}

/** The logged-in user of the current request. Nobody can log in until accounts are added in Task 4. */
export async function getSessionUser(): Promise<SessionUser | null> {
  return null;
}
