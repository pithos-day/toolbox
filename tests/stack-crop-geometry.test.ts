import { describe, expect, it } from 'vitest';
import {
  hitTest,
  moveRect,
  overlapRect,
  rectFromCorners,
  resizeRect,
} from '../src/tools/stack-crop/geometry.ts';

const bounds = { width: 100, height: 80 };

describe('rectFromCorners', () => {
  it('逆向きにドラッグしても左上と大きさに直す', () => {
    expect(rectFromCorners(50, 40, 10, 20, bounds)).toEqual({ x: 10, y: 20, w: 40, h: 20 });
  });

  it('画像の外にはみ出した分を切り詰め、最小 1px にする', () => {
    expect(rectFromCorners(-10, -5, 200, 300, bounds)).toEqual({ x: 0, y: 0, w: 100, h: 80 });
    expect(rectFromCorners(30, 30, 30, 30, bounds)).toEqual({ x: 30, y: 30, w: 1, h: 1 });
  });
});

describe('moveRect', () => {
  it('大きさを保ったまま、画像の内側に収める', () => {
    expect(moveRect({ x: 10, y: 10, w: 40, h: 30 }, 100, -100, bounds)).toEqual({
      x: 60,
      y: 0,
      w: 40,
      h: 30,
    });
  });
});

describe('resizeRect', () => {
  it('ハンドルの向きの辺だけを動かす', () => {
    expect(resizeRect({ x: 10, y: 10, w: 40, h: 30 }, 'se', 5, 6, bounds)).toEqual({
      x: 10,
      y: 10,
      w: 45,
      h: 36,
    });
    expect(resizeRect({ x: 10, y: 10, w: 40, h: 30 }, 'w', 5, 6, bounds)).toEqual({
      x: 15,
      y: 10,
      w: 35,
      h: 30,
    });
  });
});

describe('hitTest', () => {
  const rect = { x: 10, y: 10, w: 40, h: 30 };
  it('ハンドルを内側より優先する', () => {
    expect(hitTest(rect, { x: 11, y: 11 }, 3)).toBe('nw');
    expect(hitTest(rect, { x: 30, y: 25 }, 3)).toBe('inside');
    expect(hitTest(rect, { x: 90, y: 70 }, 3)).toBeUndefined();
  });
});

describe('overlapRect', () => {
  const placement = { cx: 50, cy: 40, scale: 1, rotation: 0, flip: false };

  it('B が A からはみ出した分を除く', () => {
    expect(overlapRect({ ...placement, cx: 80 }, { width: 60, height: 40 }, bounds)).toEqual({
      x: 50,
      y: 20,
      w: 50,
      h: 40,
    });
  });

  it('90 度回すと幅と高さが入れ替わる', () => {
    expect(overlapRect({ ...placement, rotation: 90 }, { width: 60, height: 20 }, bounds)).toEqual({
      x: 40,
      y: 10,
      w: 20,
      h: 60,
    });
  });

  it('重ならなければ undefined', () => {
    expect(
      overlapRect({ ...placement, cx: 500 }, { width: 60, height: 40 }, bounds),
    ).toBeUndefined();
  });
});
