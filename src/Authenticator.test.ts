import { describe, expect, it, vi } from 'vitest';

import { Authenticator } from './Authenticator.ts';

describe('Authenticator', () => {
  it('returns a token bound to the IP for the right password', () => {
    const authenticator = Authenticator.create(() => undefined, 'secret');
    const token = authenticator.authenticate('secret', '1.1.1.1');

    expect(token).toBeTypeOf('string');
    expect(authenticator.isAuthenticated('1.1.1.1', token)).toBe(true);
    expect(authenticator.isAuthenticated('2.2.2.2', token)).toBe(false);
    expect(authenticator.isAuthenticated('1.1.1.1', 'other')).toBe(false);
    expect(authenticator.isAuthenticated('1.1.1.1', undefined)).toBe(false);
  });

  it('bans an IP after 3 wrong passwords', () => {
    const banIP = vi.fn<(ip: string) => void>();
    const authenticator = Authenticator.create(banIP, 'secret');

    expect(authenticator.authenticate('wrong', '1.1.1.1')).toBeUndefined();
    expect(authenticator.authenticate('wrong', '1.1.1.1')).toBeUndefined();
    expect(banIP).not.toHaveBeenCalled();

    authenticator.authenticate('wrong', '1.1.1.1');
    expect(banIP).toHaveBeenCalledExactlyOnceWith('1.1.1.1');
  });

  it('resets the wrong password count after a login', () => {
    const banIP = vi.fn<(ip: string) => void>();
    const authenticator = Authenticator.create(banIP, 'secret');

    authenticator.authenticate('wrong', '1.1.1.1');
    authenticator.authenticate('wrong', '1.1.1.1');
    authenticator.authenticate('secret', '1.1.1.1');
    authenticator.authenticate('wrong', '1.1.1.1');

    expect(banIP).not.toHaveBeenCalled();
  });
});
