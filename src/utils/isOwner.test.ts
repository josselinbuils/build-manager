import { afterEach, describe, expect, it, vi } from 'vitest';

import { Logger } from '../Logger.ts';
import { isOwner } from './isOwner.ts';

describe('isOwner', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('asks the portfolio about the cookies', async () => {
    vi.stubGlobal('fetch', (_: string, { headers }: RequestInit) =>
      Promise.resolve(
        Response.json({
          isSignedIn: new Headers(headers).get('cookie') === 'session=right',
        }),
      ),
    );

    expect(await isOwner('session=right')).toBe(true);
    expect(await isOwner('session=wrong')).toBe(false);
    expect(await isOwner()).toBe(false);
  });

  it('refuses when the portfolio does not answer as expected', async () => {
    vi.spyOn(Logger, 'error').mockReturnValue();

    for (const answer of [
      () => Promise.reject(new TypeError('fetch failed')),
      () => Promise.resolve(new Response('<html>', { status: 404 })),
      () => Promise.resolve(Response.json({ isSignedIn: 'yes' })),
    ]) {
      vi.stubGlobal('fetch', answer);
      expect(await isOwner('session=right')).toBe(false);
    }
  });
});
