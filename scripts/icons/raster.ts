import { apply, cross, dot, lookAt, normalize, sub, type Vec2, type Vec3 } from './math.ts';
import type { Texture, WorldTriangle } from './scene.ts';

export interface Camera {
  readonly position: Vec3;
  readonly target: Vec3;
  /** 縦の画角（度） */
  readonly fov: number;
}

export interface Image {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

const NEAR = 0.1;
/** 光源はカメラに対して固定する（picoCAD と同じ）。 */
const LIGHT = normalize([-0.45, 0.8, 0.55]);
/** テクスチャを貼った面は、形が模様に埋もれないよう縁を暗くする。 */
const TEXTURE_BORDER = 0.07;

function sample(texture: Texture, u: number, v: number): number {
  const x = Math.min(texture.size - 1, Math.max(0, Math.floor(u * texture.size)));
  const y = Math.min(texture.size - 1, Math.max(0, Math.floor(v * texture.size)));
  const value = texture.values[y * texture.size + x] ?? 0;
  const border = Math.min(u, v, 1 - u, 1 - v) < TEXTURE_BORDER ? 0.35 : 1;
  return value * border;
}

function edge(a: Vec2, b: Vec2, c: Vec2): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

/**
 * フラットシェーディングの三角形を z バッファで描く。
 * アンチエイリアスはかけず、背景は透明のまま残す。
 */
export function render(triangles: readonly WorldTriangle[], camera: Camera, size: number): Image {
  const view = lookAt(camera.position, camera.target);
  const focal = 1 / Math.tan((camera.fov * Math.PI) / 360);
  const data = new Uint8ClampedArray(size * size * 4);
  const depth = new Float32Array(size * size);

  for (const triangle of triangles) {
    const points = triangle.points.map((p) => apply(view, p));
    const [p0, p1, p2] = [points[0], points[1], points[2]];
    if (!p0 || !p1 || !p2) continue;
    if (p0[2] > -NEAR || p1[2] > -NEAR || p2[2] > -NEAR) continue;

    // 裏から見えている面は法線を反転して、両面とも同じように光らせる
    let normal = normalize(cross(sub(p1, p0), sub(p2, p0)));
    if (dot(normal, p0) > 0) normal = [-normal[0], -normal[1], -normal[2]];
    const shade = 0.55 + 0.6 * Math.max(dot(normal, LIGHT), 0);

    const screen = [p0, p1, p2].map(
      (p): Vec2 => [
        ((focal * p[0]) / -p[2] + 1) * (size / 2),
        (1 - (focal * p[1]) / -p[2]) * (size / 2),
      ],
    );
    const [s0, s1, s2] = [screen[0], screen[1], screen[2]];
    if (!s0 || !s1 || !s2) continue;
    const area = edge(s0, s1, s2);
    if (Math.abs(area) < 1e-9) continue;
    const inverseDepth = [1 / -p0[2], 1 / -p1[2], 1 / -p2[2]] as const;

    const red = ((triangle.color >> 16) & 0xff) / 255;
    const green = ((triangle.color >> 8) & 0xff) / 255;
    const blue = (triangle.color & 0xff) / 255;

    const minX = Math.max(0, Math.floor(Math.min(s0[0], s1[0], s2[0])));
    const maxX = Math.min(size - 1, Math.ceil(Math.max(s0[0], s1[0], s2[0])));
    const minY = Math.max(0, Math.floor(Math.min(s0[1], s1[1], s2[1])));
    const maxY = Math.min(size - 1, Math.ceil(Math.max(s0[1], s1[1], s2[1])));

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const p: Vec2 = [x + 0.5, y + 0.5];
        const w0 = edge(s1, s2, p) / area;
        const w1 = edge(s2, s0, p) / area;
        const w2 = edge(s0, s1, p) / area;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * inverseDepth[0] + w1 * inverseDepth[1] + w2 * inverseDepth[2];
        const index = y * size + x;
        if (z <= (depth[index] ?? 0)) continue;
        depth[index] = z;

        let light = shade;
        if (triangle.texture && triangle.uvs) {
          const [uv0, uv1, uv2] = triangle.uvs;
          const u =
            (w0 * uv0[0] * inverseDepth[0] +
              w1 * uv1[0] * inverseDepth[1] +
              w2 * uv2[0] * inverseDepth[2]) /
            z;
          const v =
            (w0 * uv0[1] * inverseDepth[0] +
              w1 * uv1[1] * inverseDepth[1] +
              w2 * uv2[1] * inverseDepth[2]) /
            z;
          light *= sample(triangle.texture, u, v);
        }
        const offset = index * 4;
        data[offset] = Math.round(Math.min(1, red * light) * 255);
        data[offset + 1] = Math.round(Math.min(1, green * light) * 255);
        data[offset + 2] = Math.round(Math.min(1, blue * light) * 255);
        data[offset + 3] = 255;
      }
    }
  }
  return { width: size, height: size, data };
}
