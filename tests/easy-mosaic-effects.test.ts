import { describe, expect, it } from 'vitest';
import { blur, type Pixels, pixelate } from '../src/tools/easy-mosaic/effects.ts';

type Rgba = [number, number, number, number];

function image(width: number, height: number, paint: (x: number, y: number) => Rgba): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set(paint(x, y), (y * width + x) * 4);
  }
  return { data, width, height };
}

function pixel(pixels: Pixels, x: number, y: number): number[] {
  const i = (y * pixels.width + x) * 4;
  return [...pixels.data.slice(i, i + 4)];
}

describe('pixelate', () => {
  it('マスごとの平均の色で塗り、範囲の外は変えない', () => {
    // 左半分が黒、右半分が白の 4×2。左の 2×2 だけモザイクにする
    const pixels = image(4, 2, (x) => (x < 1 ? [0, 0, 0, 255] : [200, 100, 50, 255]));
    pixelate(pixels, { x: 0, y: 0, w: 2, h: 2 }, 2);
    expect(pixel(pixels, 0, 0)).toEqual([100, 50, 25, 255]);
    expect(pixel(pixels, 1, 1)).toEqual([100, 50, 25, 255]);
    expect(pixel(pixels, 2, 0)).toEqual([200, 100, 50, 255]);
  });

  it('割り切れない端のマスは、残りの画素だけで平均する', () => {
    const pixels = image(3, 1, (x) => [x * 100, 0, 0, 255]);
    pixelate(pixels, { x: 0, y: 0, w: 3, h: 1 }, 2);
    expect(pixel(pixels, 0, 0)[0]).toBe(50);
    expect(pixel(pixels, 1, 0)[0]).toBe(50);
    expect(pixel(pixels, 2, 0)[0]).toBe(200);
  });

  it('透明な画素の色を混ぜない', () => {
    const pixels = image(2, 1, (x) => (x === 0 ? [255, 0, 0, 255] : [0, 0, 0, 0]));
    pixelate(pixels, { x: 0, y: 0, w: 2, h: 1 }, 2);
    expect(pixel(pixels, 1, 0)).toEqual([255, 0, 0, 128]);
  });

  it('画像からはみ出した範囲は切り詰め、強度は 2 より小さくしない', () => {
    const pixels = image(2, 2, (x, y) =>
      x === 0 && y === 0 ? [255, 255, 255, 255] : [0, 0, 0, 255],
    );
    pixelate(pixels, { x: -5, y: -5, w: 100, h: 100 }, 1);
    expect(pixel(pixels, 1, 1)).toEqual(pixel(pixels, 0, 0));
  });
});

describe('blur', () => {
  it('1 色の画像は変わらない', () => {
    const pixels = image(10, 10, () => [30, 60, 90, 255]);
    blur(pixels, { x: 2, y: 2, w: 6, h: 6 }, 3);
    expect(pixel(pixels, 5, 5)).toEqual([30, 60, 90, 255]);
  });

  it('範囲の内側だけをぼかし、外の色も読む', () => {
    // 真ん中に白い点がひとつ。範囲は点の右隣から始まる
    const pixels = image(11, 11, (x, y) =>
      x === 5 && y === 5 ? [255, 255, 255, 255] : [0, 0, 0, 255],
    );
    blur(pixels, { x: 6, y: 0, w: 5, h: 11 }, 2);
    expect(pixel(pixels, 5, 5)).toEqual([255, 255, 255, 255]);
    expect(pixel(pixels, 6, 5)[0]).toBeGreaterThan(0);
    expect(pixel(pixels, 4, 5)).toEqual([0, 0, 0, 255]);
  });

  it('透明な隣の画素で色が黒ずまない', () => {
    const pixels = image(10, 1, (x) => (x < 5 ? [255, 0, 0, 255] : [0, 0, 0, 0]));
    blur(pixels, { x: 0, y: 0, w: 10, h: 1 }, 2);
    const [r, g, b, a] = pixel(pixels, 5, 0);
    expect([r, g, b]).toEqual([255, 0, 0]);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(255);
  });

  it('半径が範囲より大きくても壊れない', () => {
    const pixels = image(3, 3, (x) => [x * 100, 0, 0, 255]);
    blur(pixels, { x: 0, y: 0, w: 3, h: 3 }, 50);
    for (const value of pixels.data) expect(Number.isFinite(value)).toBe(true);
    expect(pixel(pixels, 1, 1)[3]).toBe(255);
  });
});
