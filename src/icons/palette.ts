/** PICO-8 の 16 色。picoCAD もこのパレットで描く。 */
export const PICO = {
  black: 0x000000,
  darkBlue: 0x1d2b53,
  darkPurple: 0x7e2553,
  darkGreen: 0x008751,
  brown: 0xab5236,
  darkGray: 0x5f574f,
  lightGray: 0xc2c3c7,
  white: 0xfff1e8,
  red: 0xff004d,
  orange: 0xffa300,
  yellow: 0xffec27,
  green: 0x00e436,
  blue: 0x29adff,
  lavender: 0x83769c,
  pink: 0xff77a8,
  peach: 0xffccaa,
} as const;

const PALETTE = Object.values(PICO).map((hex) => [
  (hex >> 16) & 0xff,
  (hex >> 8) & 0xff,
  hex & 0xff,
]);

/** 4x4 の Bayer 行列（0〜15）。 */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const DITHER_STRENGTH = 20;
const OUTLINE = [0, 0, 0];

function nearest(r: number, g: number, b: number): number[] {
  let best = PALETTE[0] ?? OUTLINE;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const color of PALETTE) {
    const dr = r - (color[0] ?? 0);
    const dg = g - (color[1] ?? 0);
    const db = b - (color[2] ?? 0);
    const distance = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = color;
    }
  }
  return best;
}

/**
 * レンダリング結果を PICO-8 のパレットに減色し、輪郭に 1px の黒い線を付ける。
 * 半透明は使わず、アルファは不透明か透明のどちらかにする。
 */
export function quantize(image: ImageData): void {
  const { data, width, height } = image;
  const opaque = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const p = i * 4;
      if ((data[p + 3] ?? 0) < 128) {
        data[p + 3] = 0;
        continue;
      }
      opaque[i] = 1;
      const offset = ((BAYER[(y % 4) * 4 + (x % 4)] ?? 0) / 16 - 0.5) * DITHER_STRENGTH;
      const color = nearest(
        (data[p] ?? 0) + offset,
        (data[p + 1] ?? 0) + offset,
        (data[p + 2] ?? 0) + offset,
      );
      data[p] = color[0] ?? 0;
      data[p + 1] = color[1] ?? 0;
      data[p + 2] = color[2] ?? 0;
      data[p + 3] = 255;
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (opaque[i]) continue;
      const touches =
        (x > 0 && opaque[i - 1]) ||
        (x < width - 1 && opaque[i + 1]) ||
        (y > 0 && opaque[i - width]) ||
        (y < height - 1 && opaque[i + width]);
      if (!touches) continue;
      const p = i * 4;
      data[p] = OUTLINE[0] ?? 0;
      data[p + 1] = OUTLINE[1] ?? 0;
      data[p + 2] = OUTLINE[2] ?? 0;
      data[p + 3] = 255;
    }
  }
}
