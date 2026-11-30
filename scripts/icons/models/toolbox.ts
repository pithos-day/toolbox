import { prism } from '../geometry.ts';
import { PICO } from '../palette.ts';
import { cube, group, solid } from '../scene.ts';
import type { IconSpec } from '../spec.ts';

const REST_YAW = -0.55;
const LID_OPEN = -1.95;
const LID_DEPTH = 0.86;
const LID_WIDTH = 1.66;
/** 正六角形を長い対角線で半分にした台形。底辺が奥行きと同じ長さ。 */
const LID_HEIGHT = (LID_DEPTH / 2) * (Math.sqrt(3) / 2);
const WRENCH_HIDDEN = 0.02;
const WRENCH_OUT = 0.78;
/** 正面から見たスパナ。柄の先に口の開いた頭が付く。 */
const WRENCH_PROFILE = [
  [-0.06, 0],
  [0.06, 0],
  [0.06, 0.52],
  [0.17, 0.62],
  [0.17, 0.86],
  [0.06, 0.86],
  [0.06, 0.71],
  [-0.06, 0.71],
  [-0.06, 0.86],
  [-0.17, 0.86],
  [-0.17, 0.62],
  [-0.06, 0.52],
] as const;

interface Pose {
  float: number;
  yaw: number;
  roll: number;
  lid: number;
  wrenchY: number;
  wrenchTilt: number;
}

function build({ float, yaw, roll, lid, wrenchY, wrenchTilt }: Pose) {
  // 蓋は奥の下の辺を軸に開く。断面（奥行き × 高さ）を x 方向に押し出す
  const lidProfile = [
    [0, 0],
    [LID_DEPTH, 0],
    [(LID_DEPTH * 3) / 4, LID_HEIGHT],
    [LID_DEPTH / 4, LID_HEIGHT],
  ] as const;
  const lidGroup = group(
    { position: [0, 0.8, -LID_DEPTH / 2], rotation: [lid, 0, 0] },
    solid(prism(lidProfile, LID_WIDTH), PICO.red, { rotation: [0, -Math.PI / 2, 0] }),
    cube([0.08, 0.16, 0.08], PICO.darkGray, [-0.36, LID_HEIGHT + 0.08, LID_DEPTH / 2]),
    cube([0.08, 0.16, 0.08], PICO.darkGray, [0.36, LID_HEIGHT + 0.08, LID_DEPTH / 2]),
    cube([0.8, 0.08, 0.12], PICO.darkGray, [0, LID_HEIGHT + 0.18, LID_DEPTH / 2]),
  );

  const wrench = group(
    { position: [0.3, wrenchY, 0.05], rotation: [0, 0, wrenchTilt] },
    solid(prism(WRENCH_PROFILE, 0.08), PICO.lightGray),
  );

  return group(
    { position: [0, float, 0], rotation: [0, yaw, roll] },
    group(
      { position: [0, -0.4, 0] },
      cube([1.6, 0.8, 0.8], PICO.red, [0, 0.4, 0]),
      cube([1.66, 0.08, 0.86], PICO.darkPurple, [0, 0.04, 0]),
      // 蓋を開けた時に見える中の暗がり
      cube([1.48, 0.02, 0.68], PICO.black, [0, 0.805, 0]),
      cube([0.14, 0.2, 0.05], PICO.lightGray, [-0.5, 0.72, 0.41]),
      cube([0.14, 0.2, 0.05], PICO.lightGray, [0.5, 0.72, 0.41]),
      wrench,
      lidGroup,
    ),
  );
}

/** 赤い道具箱。普段は止まっていて、hover で蓋が開いてレンチが飛び出し、ふわふわ揺れる。 */
export const toolbox: IconSpec = {
  name: 'toolbox',
  size: 80,
  fps: 8,
  camera: { position: [0.18, 1.5, 4.6], target: [0.18, 0.25, 0], fov: 30 },
  frames: { idle: 1, intro: 3, loop: 8 },
  build(phase, t) {
    const wave = Math.sin(t * Math.PI * 2);
    if (phase === 'idle') {
      return build({
        float: 0,
        yaw: REST_YAW,
        roll: 0,
        lid: 0,
        wrenchY: WRENCH_HIDDEN,
        wrenchTilt: 0,
      });
    }
    if (phase === 'intro') {
      return build({
        float: 0,
        yaw: REST_YAW,
        roll: 0,
        lid: LID_OPEN * t,
        wrenchY: WRENCH_HIDDEN + (WRENCH_OUT - WRENCH_HIDDEN) * t,
        wrenchTilt: 0,
      });
    }
    return build({
      float: Math.abs(wave) * 0.06,
      yaw: REST_YAW + wave * 0.2,
      roll: wave * 0.04,
      lid: LID_OPEN + wave * 0.12,
      wrenchY: WRENCH_OUT + wave * 0.05,
      wrenchTilt: wave * 0.2,
    });
  },
};
