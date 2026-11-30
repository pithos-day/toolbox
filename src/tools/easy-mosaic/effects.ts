import { clamp, type Rect } from '../stack-crop/geometry.ts';

/** RGBA の画素の並び。ImageData と同じ形で、テストでは canvas なしで作れる。 */
export interface Pixels {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
}

/** 効果が弱すぎて中身が読めてしまわないよう、強度はこれより小さくしない。 */
export const MIN_STRENGTH = 2;

/** rect を画素の範囲の内側に収める。はみ出した分は切り詰める。 */
function inside(
  pixels: Pixels,
  rect: Rect,
): { left: number; top: number; right: number; bottom: number } {
  return {
    left: clamp(Math.round(rect.x), 0, pixels.width),
    top: clamp(Math.round(rect.y), 0, pixels.height),
    right: clamp(Math.round(rect.x + rect.w), 0, pixels.width),
    bottom: clamp(Math.round(rect.y + rect.h), 0, pixels.height),
  };
}

/**
 * rect を block×block のマスに分け、マスごとの平均の色で塗る。マスは rect の左上から数える。
 * 透明な画素の色が混ざって縁が黒ずまないよう、不透明度で重みを付けて平均する。
 */
export function pixelate(pixels: Pixels, rect: Rect, block: number): void {
  const size = Math.max(MIN_STRENGTH, Math.round(block));
  const { data, width } = pixels;
  const { left, top, right, bottom } = inside(pixels, rect);
  for (let y0 = top; y0 < bottom; y0 += size) {
    const y1 = Math.min(y0 + size, bottom);
    for (let x0 = left; x0 < right; x0 += size) {
      const x1 = Math.min(x0 + size, right);
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * width + x) * 4;
          const alpha = data[i + 3] ?? 0;
          r += (data[i] ?? 0) * alpha;
          g += (data[i + 1] ?? 0) * alpha;
          b += (data[i + 2] ?? 0) * alpha;
          a += alpha;
        }
      }
      const count = (x1 - x0) * (y1 - y0);
      const color = a > 0 ? [r / a, g / a, b / a, a / count] : [0, 0, 0, 0];
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          data.set(color, (y * width + x) * 4);
        }
      }
    }
  }
}

/**
 * 1 列ぶんの箱型の平均。端より外は端の画素が続いているものとして扱う。
 * start は列の先頭、stride は隣の画素までの距離（どちらも Float32Array の添字）。
 */
function boxLine(
  source: Float32Array,
  target: Float32Array,
  start: number,
  stride: number,
  count: number,
  radius: number,
): void {
  const at = (index: number) => start + clamp(index, 0, count - 1) * stride;
  const span = radius * 2 + 1;
  for (let channel = 0; channel < 4; channel++) {
    let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += source[at(k) + channel] ?? 0;
    for (let i = 0; i < count; i++) {
      target[start + i * stride + channel] = sum / span;
      sum += (source[at(i + radius + 1) + channel] ?? 0) - (source[at(i - radius) + channel] ?? 0);
    }
  }
}

/** blur で、rect の外から読む画素の幅。これだけ広く渡せば、範囲の縁も自然にぼける。 */
export function blurMargin(radius: number): number {
  return Math.max(MIN_STRENGTH, Math.round(radius)) * 3;
}

/**
 * rect の内側をぼかす。箱型の平均を縦横 3 回ずつかけて、ガウスぼかしに近づける。
 * 色は pixels 全体から読み（rect の外も使う）、書き換えるのは rect の内側だけ。
 */
export function blur(pixels: Pixels, rect: Rect, radius: number): void {
  const r = Math.max(MIN_STRENGTH, Math.round(radius));
  const { data, width, height } = pixels;
  const { left, top, right, bottom } = inside(pixels, rect);
  if (right <= left || bottom <= top) return;

  // 不透明度を掛けた値でぼかし、透明な画素の色が混ざらないようにする
  const buffer = new Float32Array(width * height * 4);
  for (let i = 0; i < buffer.length; i += 4) {
    const alpha = (data[i + 3] ?? 0) / 255;
    buffer[i] = (data[i] ?? 0) * alpha;
    buffer[i + 1] = (data[i + 1] ?? 0) * alpha;
    buffer[i + 2] = (data[i + 2] ?? 0) * alpha;
    buffer[i + 3] = data[i + 3] ?? 0;
  }
  const scratch = new Float32Array(buffer.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < height; y++) boxLine(buffer, scratch, y * width * 4, 4, width, r);
    for (let x = 0; x < width; x++) boxLine(scratch, buffer, x * 4, width * 4, height, r);
  }

  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const i = (y * width + x) * 4;
      const alpha = buffer[i + 3] ?? 0;
      const scale = alpha > 0 ? 255 / alpha : 0;
      data[i] = (buffer[i] ?? 0) * scale;
      data[i + 1] = (buffer[i + 1] ?? 0) * scale;
      data[i + 2] = (buffer[i + 2] ?? 0) * scale;
      data[i + 3] = alpha;
    }
  }
}
