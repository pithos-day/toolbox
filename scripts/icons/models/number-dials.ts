import type { Triangle } from '../geometry.ts';
import { prism } from '../geometry.ts';
import type { Vec2, Vec3 } from '../math.ts';
import { PICO } from '../palette.ts';
import { cube, group, type SceneNode, solid, type Texture } from '../scene.ts';
import type { IconSpec } from '../spec.ts';

const FACES = 10;
const STEP = (Math.PI * 2) / FACES;
const RADIUS = 0.42;
const WHEEL_WIDTH = 0.36;
const GAP = 0.08;
const PITCH = WHEEL_WIDTH + GAP;
const REST_DIGITS = [3, 1, 4] as const;
/** 1 ループで回る回数。ダイヤルごとに変えて、ばらばらに回って見せる。 */
const TURNS = [1, 2, 3] as const;

/** 3x5 の数字。1 行 3 ビットで、上の行から並べる。 */
const GLYPHS = [
  [7, 5, 5, 5, 7],
  [2, 6, 2, 2, 7],
  [7, 1, 7, 4, 7],
  [7, 1, 3, 1, 7],
  [5, 5, 7, 1, 1],
  [7, 4, 7, 1, 7],
  [7, 4, 7, 5, 7],
  [7, 1, 1, 2, 2],
  [7, 5, 7, 5, 7],
  [7, 5, 7, 1, 7],
] as const;

const TEXTURE_SIZE = 7;

function digitTexture(digit: number): Texture {
  const values = new Float32Array(TEXTURE_SIZE * TEXTURE_SIZE).fill(1);
  const rows = GLYPHS[digit] ?? GLYPHS[0];
  rows.forEach((bits, row) => {
    for (let col = 0; col < 3; col++) {
      if (bits & (4 >> col)) values[(row + 1) * TEXTURE_SIZE + col + 2] = 0.12;
    }
  });
  return { size: TEXTURE_SIZE, values };
}

/** 角度 angle の向き（yz 平面）にある点。0 で手前（+z）を向く。 */
function onRim(x: number, angle: number, radius = RADIUS): Vec3 {
  return [x, radius * Math.sin(angle), radius * Math.cos(angle)];
}

/** ダイヤルの 1 面。手前に来た時に数字が正立するよう UV を貼る。 */
function face(center: number): Triangle[] {
  const half = WHEEL_WIDTH / 2;
  const top = center + STEP / 2;
  const bottom = center - STEP / 2;
  const [a, b, c, d] = [
    onRim(-half, top),
    onRim(half, top),
    onRim(half, bottom),
    onRim(-half, bottom),
  ];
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

/** x 軸を中心にした正多角形の円盤。 */
function disk(radius: number, width: number, color: number, x: number): SceneNode {
  const outline: Vec2[] = Array.from({ length: FACES }, (_, i) => {
    const angle = (i + 0.5) * STEP;
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  });
  return solid(prism(outline, width), color, {
    position: [x, 0, 0],
    rotation: [0, Math.PI / 2, 0],
  });
}

/** 数字が手前に来る向きを angle で決める。数字 d は角度 -d * STEP に貼る（上から下へ数字が増える）。 */
function wheel(spin: number, x: number): SceneNode {
  const faces = Array.from({ length: FACES }, (_, digit) =>
    solid(face(-digit * STEP), PICO.peach, { texture: digitTexture(digit) }),
  );
  return group(
    { position: [x, 0, 0], rotation: [spin, 0, 0] },
    ...faces,
    disk(RADIUS * 0.96, WHEEL_WIDTH - 0.01, PICO.peach, 0),
  );
}

function build(spins: readonly number[]): SceneNode {
  const wheels = spins.map((spin, i) => wheel(spin, (i - 1) * PITCH));
  // ダイヤルの間と両端に真鍮の仕切り板を挟む
  const plates = [-1.5, -0.5, 0.5, 1.5].map((i) =>
    disk(RADIUS * 1.12, GAP * 0.6, PICO.orange, i * PITCH),
  );
  const span = PITCH * 3 + GAP;
  return group(
    { rotation: [0, -0.4, 0] },
    ...wheels,
    ...plates,
    cube([span, 0.1, RADIUS * 2.2], PICO.brown, [0, -RADIUS * 1.12 - 0.05, 0]),
    cube([span, RADIUS * 2.24, 0.1], PICO.brown, [0, 0, -RADIUS * 1.1 - 0.05]),
  );
}

/** 手前の数字の面を少し上に向けて、カメラと光の方へ向ける。 */
const FACE_UP = 0.36;
const restSpin = (digit: number) => -digit * STEP - FACE_UP;

/** アンティークな数字ダイヤルが 3 つ並んだ錠前。hover でダイヤルがそれぞれの速さで回る。 */
export const numberDials: IconSpec = {
  name: 'number-dials',
  size: 64,
  fps: 10,
  camera: { position: [0, 1.4, 3.4], target: [0, -0.02, 0], fov: 30 },
  frames: { idle: 1, intro: 0, loop: 16 },
  build(phase, t) {
    return build(
      REST_DIGITS.map((digit, i) => {
        const turns = phase === 'loop' ? (TURNS[i] ?? 1) : 0;
        return restSpin(digit) + turns * t * Math.PI * 2;
      }),
    );
  },
};
