/**
 * 青い漆喰の壁のような、継ぎ目なくループするタイルを生成する。
 * 格子の座標を周期で折り返したバリューノイズを重ね、エンボスで凹凸を付ける。
 */
const SIZE = 128;
const BASE = [52, 92, 186];

function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** 1 辺を cells 個に区切った、周期 cells のバリューノイズ（0〜1）。 */
function periodicNoise(x: number, y: number, cells: number, seed: number): number {
  const fx = (x / SIZE) * cells;
  const fy = (y / SIZE) * cells;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = smooth(fx - x0);
  const ty = smooth(fy - y0);
  const wrap = (v: number) => ((v % cells) + cells) % cells;
  const a = hash(wrap(x0), wrap(y0), seed);
  const b = hash(wrap(x0 + 1), wrap(y0), seed);
  const c = hash(wrap(x0), wrap(y0 + 1), seed);
  const d = hash(wrap(x0 + 1), wrap(y0 + 1), seed);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}

function heightMap(): Float32Array {
  const height = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      height[y * SIZE + x] =
        0.4 * periodicNoise(x, y, 4, 1) +
        0.3 * periodicNoise(x, y, 8, 2) +
        0.2 * periodicNoise(x, y, 16, 3) +
        0.15 * periodicNoise(x, y, 32, 4) +
        0.12 * hash(x, y, 5);
    }
  }
  return height;
}

export function createStuccoTile(): string | undefined {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  const height = heightMap();
  const at = (x: number, y: number) =>
    height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)] ?? 0;
  const image = ctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      // 左上から光が当たっているように見せる
      const relief = (at(x - 1, y - 1) - at(x + 1, y + 1)) * 2.2;
      const light = 0.78 + relief + (at(x, y) - 0.6) * 0.35;
      const p = (y * SIZE + x) * 4;
      image.data[p] = Math.min(255, (BASE[0] ?? 0) * light);
      image.data[p + 1] = Math.min(255, (BASE[1] ?? 0) * light);
      image.data[p + 2] = Math.min(255, (BASE[2] ?? 0) * light);
      image.data[p + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}
