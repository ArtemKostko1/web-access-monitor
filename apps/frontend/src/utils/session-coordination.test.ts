// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, expect, it, vi } from 'vitest';
import { withSessionLock } from './session-coordination';

afterEach(() => vi.unstubAllGlobals());

it('serializes overlapping requests with IndexedDB when Web Locks are unavailable', async () => {
  vi.stubGlobal(
    'navigator',
    Object.assign(Object.create(navigator), { locks: undefined }),
  );
  let release!: () => void;
  const firstWait = new Promise<void>((resolve) => {
    release = resolve;
  });
  const order: string[] = [];
  const first = withSessionLock(async () => {
    order.push('first');
    await firstWait;
    return 1;
  });
  const second = withSessionLock(async () => {
    order.push('second');
    return 2;
  });
  await vi.waitFor(() => expect(order).toEqual(['first']));
  release();
  expect(await Promise.all([first, second])).toEqual([1, 2]);
  expect(order).toEqual(['first', 'second']);
});
