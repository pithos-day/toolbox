import { box, type Triangle } from './geometry.ts';
import { type Affine, apply, compose, fromPose, IDENTITY, type Vec2, type Vec3 } from './math.ts';

/** 正方形のグレースケール画像（0〜1）。 */
export interface Texture {
  readonly size: number;
  readonly values: Float32Array;
}

export interface SceneNode {
  readonly position?: Vec3;
  readonly rotation?: Vec3;
  readonly triangles?: readonly Triangle[];
  /** 0xRRGGBB（sRGB） */
  readonly color?: number;
  readonly texture?: Texture;
  readonly children?: readonly SceneNode[];
}

export interface WorldTriangle {
  readonly points: readonly [Vec3, Vec3, Vec3];
  readonly uvs?: readonly [Vec2, Vec2, Vec2] | undefined;
  readonly color: number;
  readonly texture?: Texture | undefined;
}

interface Pose {
  position?: Vec3;
  rotation?: Vec3;
}

export function group(pose: Pose, ...children: SceneNode[]): SceneNode {
  return { ...pose, children };
}

export function solid(
  triangles: readonly Triangle[],
  color: number,
  pose: Pose & { texture?: Texture } = {},
): SceneNode {
  return { ...pose, triangles, color };
}

export function cube(size: Vec3, color: number, position: Vec3 = [0, 0, 0]): SceneNode {
  return solid(box(...size), color, { position });
}

/** シーンの木をたどって、ワールド座標の三角形の一覧にする。 */
export function flatten(
  node: SceneNode,
  parent: Affine = IDENTITY,
  out: WorldTriangle[] = [],
): WorldTriangle[] {
  const matrix = compose(parent, fromPose(node.position ?? [0, 0, 0], node.rotation ?? [0, 0, 0]));
  for (const triangle of node.triangles ?? []) {
    const [a, b, c] = triangle.points;
    out.push({
      points: [apply(matrix, a), apply(matrix, b), apply(matrix, c)],
      uvs: triangle.uvs,
      color: node.color ?? 0xffffff,
      texture: node.texture,
    });
  }
  for (const child of node.children ?? []) flatten(child, matrix, out);
  return out;
}
