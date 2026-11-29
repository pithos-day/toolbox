import { at, type Vec2, type Vec3 } from './math.ts';

export interface Triangle {
  readonly points: readonly [Vec3, Vec3, Vec3];
  readonly uvs?: readonly [Vec2, Vec2, Vec2];
}

function quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3): Triangle[] {
  return [
    {
      points: [a, b, c],
      uvs: [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
    },
    {
      points: [a, c, d],
      uvs: [
        [0, 0],
        [1, 1],
        [0, 1],
      ],
    },
  ];
}

/** 原点を中心にした直方体。各面に 0〜1 の UV を貼る。 */
export function box(width: number, height: number, depth: number): Triangle[] {
  const [x, y, z] = [width / 2, height / 2, depth / 2];
  return [
    ...quad([x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]),
    ...quad([-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]),
    ...quad([-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]),
    ...quad([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]),
    ...quad([-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]),
    ...quad([x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]),
  ];
}

function signedArea(polygon: readonly Vec2[]): number {
  let area = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [x0, y0] = at(polygon, i);
    const [x1, y1] = at(polygon, (i + 1) % polygon.length);
    area += x0 * y1 - x1 * y0;
  }
  return area / 2;
}

function turn(a: Vec2, b: Vec2, c: Vec2): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function contains(a: Vec2, b: Vec2, c: Vec2, p: Vec2): boolean {
  return turn(a, b, p) >= 0 && turn(b, c, p) >= 0 && turn(c, a, p) >= 0;
}

/** 単純多角形を耳刈り取り法で三角形に分ける。凹んだ多角形も扱える。 */
export function triangulate(polygon: readonly Vec2[]): [number, number, number][] {
  const indices = polygon.map((_, index) => index);
  if (signedArea(polygon) < 0) indices.reverse();
  const triangles: [number, number, number][] = [];

  while (indices.length > 3) {
    let clipped = false;
    for (let i = 0; i < indices.length; i++) {
      const prev = at(indices, (i + indices.length - 1) % indices.length);
      const cur = at(indices, i);
      const next = at(indices, (i + 1) % indices.length);
      const [a, b, c] = [at(polygon, prev), at(polygon, cur), at(polygon, next)];
      if (turn(a, b, c) <= 1e-12) continue;
      const blocked = indices.some(
        (other) =>
          other !== prev &&
          other !== cur &&
          other !== next &&
          contains(a, b, c, at(polygon, other)),
      );
      if (blocked) continue;
      triangles.push([prev, cur, next]);
      indices.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) throw new Error('polygon is not simple');
  }
  triangles.push([at(indices, 0), at(indices, 1), at(indices, 2)]);
  return triangles;
}

/** xy 平面の多角形を z 方向に押し出した角柱。z は -depth/2〜depth/2。 */
export function prism(polygon: readonly Vec2[], depth: number): Triangle[] {
  const front = (p: Vec2): Vec3 => [p[0], p[1], depth / 2];
  const back = (p: Vec2): Vec3 => [p[0], p[1], -depth / 2];
  const triangles: Triangle[] = [];
  for (const [i, j, k] of triangulate(polygon)) {
    const [a, b, c] = [at(polygon, i), at(polygon, j), at(polygon, k)];
    triangles.push({ points: [front(a), front(b), front(c)] });
    triangles.push({ points: [back(a), back(c), back(b)] });
  }
  for (let i = 0; i < polygon.length; i++) {
    const a = at(polygon, i);
    const b = at(polygon, (i + 1) % polygon.length);
    triangles.push(...quad(front(a), back(a), back(b), front(b)));
  }
  return triangles;
}

/** xy 平面に寝かせたトーラス。分割数を減らすとローポリの輪になる。 */
export function torus(
  radius: number,
  tube: number,
  radialSegments: number,
  tubularSegments: number,
): Triangle[] {
  const point = (i: number, j: number): Vec3 => {
    const u = (i / tubularSegments) * Math.PI * 2;
    const v = (j / radialSegments) * Math.PI * 2;
    const r = radius + tube * Math.cos(v);
    return [r * Math.cos(u), r * Math.sin(u), tube * Math.sin(v)];
  };
  const triangles: Triangle[] = [];
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      triangles.push(...quad(point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)));
    }
  }
  return triangles;
}
