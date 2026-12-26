let last: Promise<unknown> = Promise.resolve();

/**
 * Runs `paint` after those asked for before it, each in a task of its own. A
 * painting takes long, and several in one go would hold back every press.
 */
export function inTurn(paint: () => void): Promise<void> {
  const done = last.then(() => new Promise<void>((resolve) => setTimeout(resolve, 0))).then(paint);
  last = done.catch(() => {});
  return done;
}
