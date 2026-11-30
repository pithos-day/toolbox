import { describe, expect, it } from 'vitest';
import { insideShape, squareCorner } from '../src/tools/easy-mosaic/shape.ts';

const rect = { x: 0, y: 0, w: 100, h: 50 };

describe('insideShape', () => {
  it('四角は外接する四角の内側すべて', () => {
    expect(insideShape('rect', rect, { x: 2, y: 2 })).toBe(true);
    expect(insideShape('rect', rect, { x: 120, y: 2 })).toBe(false);
  });

  it('楕円は四角の隅を含まない', () => {
    expect(insideShape('ellipse', rect, { x: 50, y: 25 })).toBe(true);
    expect(insideShape('ellipse', rect, { x: 95, y: 25 })).toBe(true);
    expect(insideShape('ellipse', rect, { x: 5, y: 5 })).toBe(false);
  });
});

describe('squareCorner', () => {
  it('長い方の辺にそろえ、ドラッグの向きを保つ', () => {
    expect(squareCorner({ x: 10, y: 10 }, { x: 40, y: 20 })).toEqual({ x: 40, y: 40 });
    expect(squareCorner({ x: 10, y: 10 }, { x: 0, y: -20 })).toEqual({ x: -20, y: -20 });
  });
});
