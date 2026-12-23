import { setTimeout as wait } from 'node:timers/promises';

/** Runs `work` and answers no sooner than `ms`, so that quick and slow cases look the same. */
export async function atLeast(ms: number, work: () => Promise<void>): Promise<void> {
  await Promise.all([work(), wait(ms)]);
}
