import { describe, expect, it } from 'vitest';
import { hardnessOf } from './hardness';

describe('hardnessOf', () => {
  it('has three labels, and none when nothing was tried', () => {
    expect([600, 200, 10].map((worked) => hardnessOf(worked, 600))).toEqual(['easy', 'medium', 'hard']);
    expect(hardnessOf(0, 0)).toBeNull();
  });
});
