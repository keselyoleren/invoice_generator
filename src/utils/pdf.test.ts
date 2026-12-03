import { describe, expect, it } from 'vitest';
import { paginate } from './pdf';

describe('paginate', () => {
  const cap = (n: number) => () => n;

  it('keeps a short document on one page', () => {
    expect(paginate(80, [0, 40, 80], cap(100))).toEqual([[0, 80]]);
  });

  it('breaks only at block boundaries', () => {
    // rows of 30px; page capacity 100 → cut at 90, then 180, then end
    const cuts = [0, 30, 60, 90, 120, 150, 180, 210];
    expect(paginate(210, cuts, cap(100))).toEqual([
      [0, 90],
      [90, 180],
      [180, 210],
    ]);
  });

  it('hard-cuts a single block taller than a page', () => {
    expect(paginate(250, [0, 250], cap(100))).toEqual([
      [0, 100],
      [100, 200],
      [200, 250],
    ]);
  });

  it('uses per-page capacity', () => {
    const cuts = [0, 50, 100, 150, 200];
    // first page fits 100, later pages only 60
    expect(paginate(200, cuts, i => (i === 0 ? 100 : 60))).toEqual([
      [0, 100],
      [100, 150],
      [150, 200],
    ]);
  });
});
