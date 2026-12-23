import { useState } from 'react';

interface ClientToken {
  /** The same token for the same contents, however often they are sent. */
  tokenFor(contents: unknown): string;
  /** Call it once the contents were accepted, so that sending them again makes something new. */
  renew(): void;
}

/**
 * Lets the server recognize a request that is sent again because its answer was
 * lost, so that it creates one trip and not two. Changed contents get another
 * token: with the old one, the server would answer with the trip as it was first
 * filled in, and the changes would be lost.
 */
export function useClientToken(): ClientToken {
  const [token] = useState(createToken);
  return token;
}

function createToken(): ClientToken {
  let last: { contents: string; token: string } | null = null;
  return {
    tokenFor(value) {
      const contents = JSON.stringify(value);
      if (last?.contents !== contents) last = { contents, token: crypto.randomUUID() };
      return last.token;
    },
    renew() {
      last = null;
    },
  };
}
