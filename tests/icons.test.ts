import { describe, expect, it } from 'vitest';
import { triangulate } from '../scripts/icons/geometry.ts';
import type { Vec2 } from '../scripts/icons/math.ts';

describe('triangulate', () => {
  it('凹んだ多角形を n - 2 個の三角形に分ける', () => {
    const arrow: Vec2[] = [
      [0, 0],
      [2, 0],
      [2, 2],
      [1, 1],
      [0, 2],
    ];
    expect(triangulate(arrow)).toHaveLength(3);
  });

  it('時計回りの多角形も扱える', () => {
    const square: Vec2[] = [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ];
    expect(triangulate(square)).toHaveLength(2);
  });
});
