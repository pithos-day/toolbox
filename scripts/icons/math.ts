export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];

/** 3x4 のアフィン変換（行優先）。最後の列が平行移動。 */
export type Affine = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export const IDENTITY: Affine = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

/** 配列の要素を取り出す。範囲外は実装の誤りなので例外にする。 */
export function at<T>(list: readonly T[], index: number): T {
  const value = list[index];
  if (value === undefined) throw new RangeError(`index ${index} is out of range`);
  return value;
}

export function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

/** 平行移動と、three.js と同じ XYZ 順のオイラー角から変換を作る。 */
export function fromPose(position: Vec3, rotation: Vec3): Affine {
  const [a, b] = [Math.cos(rotation[0]), Math.sin(rotation[0])];
  const [c, d] = [Math.cos(rotation[1]), Math.sin(rotation[1])];
  const [e, f] = [Math.cos(rotation[2]), Math.sin(rotation[2])];
  const [ae, af, be, bf] = [a * e, a * f, b * e, b * f];
  return [
    c * e,
    -c * f,
    d,
    position[0],
    af + be * d,
    ae - bf * d,
    -b * c,
    position[1],
    bf - ae * d,
    be + af * d,
    a * c,
    position[2],
  ];
}

export function compose(a: Affine, b: Affine): Affine {
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23] = a;
  const [b00, b01, b02, b03, b10, b11, b12, b13, b20, b21, b22, b23] = b;
  return [
    a00 * b00 + a01 * b10 + a02 * b20,
    a00 * b01 + a01 * b11 + a02 * b21,
    a00 * b02 + a01 * b12 + a02 * b22,
    a00 * b03 + a01 * b13 + a02 * b23 + a03,
    a10 * b00 + a11 * b10 + a12 * b20,
    a10 * b01 + a11 * b11 + a12 * b21,
    a10 * b02 + a11 * b12 + a12 * b22,
    a10 * b03 + a11 * b13 + a12 * b23 + a13,
    a20 * b00 + a21 * b10 + a22 * b20,
    a20 * b01 + a21 * b11 + a22 * b21,
    a20 * b02 + a21 * b12 + a22 * b22,
    a20 * b03 + a21 * b13 + a22 * b23 + a23,
  ];
}

export function apply(m: Affine, p: Vec3): Vec3 {
  const [m00, m01, m02, m03, m10, m11, m12, m13, m20, m21, m22, m23] = m;
  return [
    m00 * p[0] + m01 * p[1] + m02 * p[2] + m03,
    m10 * p[0] + m11 * p[1] + m12 * p[2] + m13,
    m20 * p[0] + m21 * p[1] + m22 * p[2] + m23,
  ];
}

/** ワールド座標からカメラ座標への変換。カメラは -z 方向を向く。 */
export function lookAt(eye: Vec3, target: Vec3): Affine {
  const z = normalize(sub(eye, target));
  const x = normalize(cross([0, 1, 0], z));
  const y = cross(z, x);
  return [
    x[0],
    x[1],
    x[2],
    -dot(x, eye),
    y[0],
    y[1],
    y[2],
    -dot(y, eye),
    z[0],
    z[1],
    z[2],
    -dot(z, eye),
  ];
}

/** 再現できる乱数（mulberry32）。 */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
