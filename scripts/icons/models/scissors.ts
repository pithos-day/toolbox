import { prism, torus } from '../geometry.ts';
import type { Vec2 } from '../math.ts';
import { PICO } from '../palette.ts';
import { cube, group, type SceneNode, solid } from '../scene.ts';
import type { IconSpec } from '../spec.ts';

const REST_OPEN = 0.3;
const PAPER_LEFT = 0.15;
const SLIT_END = 0.5;
const PAPER_RIGHT = 1.3;
const STRIP_GAP = 0.02;
const PAPER_THICKNESS = 0.02;

/** 刃と持ち手の片側。sign で上下を反転する。 */
function blade(sign: 1 | -1, open: number): SceneNode {
  const outline: Vec2[] = [
    [1.1, 0],
    [0.95, 0.08],
    [0.4, 0.14],
    [0, 0.1],
    [-0.42, -0.06],
    [-0.5, -0.15],
    [-0.4, -0.17],
    [-0.05, -0.05],
    [0.1, 0],
  ].map(([x = 0, y = 0]) => [x, y * sign]);
  return group(
    { position: [0, 0, 0.03 * sign], rotation: [0, 0, open * sign] },
    solid(prism(outline, 0.05), PICO.lightGray),
    solid(torus(0.17, 0.055, 4, 8), PICO.blue, { position: [-0.64, -0.26 * sign, 0] }),
  );
}

/** 切り込みの入った紙。切り込みより手前の 2 本の帯は、根元を軸に曲がる。 */
function sheet(color: number, halfDepth: number, left: number, curl: number): SceneNode[] {
  const depth = halfDepth - STRIP_GAP;
  const strips = [1, -1].map((side) =>
    group(
      { position: [SLIT_END, 0, side * (STRIP_GAP + depth / 2)], rotation: [0, 0, curl] },
      cube([SLIT_END - left, PAPER_THICKNESS, depth], color, [-(SLIT_END - left) / 2, 0, 0]),
    ),
  );
  return [
    cube([PAPER_RIGHT - SLIT_END, PAPER_THICKNESS, halfDepth * 2], color, [
      (SLIT_END + PAPER_RIGHT) / 2,
      0,
      0,
    ]),
    ...strips,
  ];
}

function build(open: number, shake: number): SceneNode {
  const curl = 0.05 + 0.25 * open;
  return group(
    { rotation: [0, -0.3, 0] },
    group(
      { position: [-0.3, 0, 0] },
      group({ position: [0, 0.012, 0] }, ...sheet(PICO.white, 0.4, PAPER_LEFT, -curl)),
      group({ position: [0.1, -0.012, 0] }, ...sheet(PICO.pink, 0.48, PAPER_LEFT + 0.1, curl)),
      group(
        { position: [shake, 0, 0] },
        blade(1, open),
        blade(-1, open),
        solid(torus(0.03, 0.03, 3, 6), PICO.darkGray, { position: [0, 0, 0.07] }),
      ),
    ),
  );
}

/** 2 枚重ねの紙を切っているハサミ。hover でチョキチョキ切る。 */
export const scissors: IconSpec = {
  name: 'scissors',
  size: 64,
  fps: 10,
  camera: { position: [0.05, 2.2, 4.4], target: [0.05, 0.12, 0], fov: 30 },
  frames: { idle: 1, intro: 0, loop: 6 },
  build(phase, t) {
    if (phase !== 'loop') return build(REST_OPEN, 0);
    const snip = 0.5 + 0.5 * Math.cos(t * Math.PI * 2);
    return build(0.03 + 0.4 * snip, Math.sin(t * Math.PI * 2) * 0.04);
  },
};
