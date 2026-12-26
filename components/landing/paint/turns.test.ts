import { describe, expect, it } from 'vitest';
import { inTurn } from './turns';

describe('painting in turn', () => {
  it('lets the page answer between two paintings', async () => {
    const done: string[] = [];
    const first = inTurn(() => {
      done.push('first');
      setTimeout(() => done.push('a press'), 0);
    });
    const second = inTurn(() => done.push('second'));
    await Promise.all([first, second]);
    expect(done).toEqual(['first', 'a press', 'second']);
  });

  it('goes on after a painting that failed', async () => {
    const failed = inTurn(() => {
      throw new Error('no paint');
    });
    const next = inTurn(() => {});
    await expect(failed).rejects.toThrow('no paint');
    await expect(next).resolves.toBeUndefined();
  });
});
