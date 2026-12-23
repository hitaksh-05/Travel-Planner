// What someone typed but could not save because their login had ended. It waits
// in this tab until they are back. Never keep passwords here.

const keyOf = (userId: string, name: string) => `draft:${userId}:${name}`;

export function keepDraft(userId: string, name: string, value: unknown): void {
  try {
    sessionStorage.setItem(keyOf(userId, name), JSON.stringify(value));
  } catch {
    // Blocked by the browser's settings, or full.
  }
}

/** Null when there is none. Only the person who wrote it gets it. */
export function readDraft<T>(userId: string, name: string): T | null {
  try {
    return JSON.parse(sessionStorage.getItem(keyOf(userId, name)) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

export function dropDraft(userId: string, name: string): void {
  try {
    sessionStorage.removeItem(keyOf(userId, name));
  } catch {
    // As above.
  }
}
