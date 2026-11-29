import { box } from '../geometry.ts';
import { createRandom } from '../math.ts';
import { PICO } from '../palette.ts';
import { group, type SceneNode, solid, type Texture } from '../scene.ts';
import type { IconSpec } from '../spec.ts';

const TEXTURE_SIZE = 8;
const CELL = 0.5;
const REST_YAW = -Math.PI / 4;

function noiseTexture(random: () => number): Texture {
  const values = new Float32Array(TEXTURE_SIZE * TEXTURE_SIZE);
  // 暗くなりすぎないよう、明るい側に寄せる
  for (let i = 0; i < values.length; i++) values[i] = (70 + random() * 185) / 255;
  return { size: TEXTURE_SIZE, values };
}

function build(yaw: number, seed: number): SceneNode {
  const random = createRandom(seed);
  const cells: SceneNode[] = [];
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      for (const z of [-1, 1]) {
        // 手前の上の角を 1 個欠けさせる
        if (x === 1 && y === 1 && z === 1) continue;
        cells.push(
          solid(box(CELL, CELL, CELL), PICO.white, {
            position: [(x * CELL) / 2, (y * CELL) / 2, (z * CELL) / 2],
            texture: noiseTexture(random),
          }),
        );
      }
    }
  }
  return group({ rotation: [0, yaw, 0] }, ...cells);
}

/** ホワイトノイズの 2x2x2 のキューブから、角が 1 個欠けている。hover で回って砂嵐が動く。 */
export const noiseCube: IconSpec = {
  name: 'noise-cube',
  size: 64,
  fps: 10,
  camera: { position: [0, 1.9, 3.3], target: [0, 0, 0], fov: 30 },
  frames: { idle: 1, intro: 0, loop: 16 },
  build(phase, t, frame) {
    const yaw = phase === 'loop' ? REST_YAW + t * Math.PI * 2 : REST_YAW;
    return build(yaw, frame + 1);
  },
};
