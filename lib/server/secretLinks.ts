import { createHash, randomBytes } from 'node:crypto';

/** The secret of a link that someone passes on. Only its hash is stored. */
export function newSecret(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashSecret(token) };
}

export const hashSecret = (token: string): string => createHash('sha256').update(token).digest('base64url');
