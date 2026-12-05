import { describe, expect, it } from 'vitest';

import { hasOption } from './hasOption.ts';

describe('hasOption', () => {
  it('finds long and short options', () => {
    expect(hasOption(['portfolio', '--clean'], 'clean')).toBe(true);
    expect(hasOption(['-c', 'portfolio'], 'clean')).toBe(true);
    expect(hasOption(['portfolio'], 'clean')).toBe(false);
  });
});
