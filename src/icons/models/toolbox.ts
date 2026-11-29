import { Group } from 'three';
import { createHoverClock, smoothstep } from '../motion';
import { PICO } from '../palette';
import type { IconModel } from '../types';
import { box, iconCamera } from './parts';

const REST_YAW = -0.55;
const LID_OPEN = -1.95;

/** 赤い道具箱。いつもふわふわ浮いていて、hover で蓋が開いてドライバーが飛び出す。 */
export function createToolbox(): IconModel {
  const root = new Group();
  const body = new Group();
  body.position.y = -0.4;
  root.add(body);

  body.add(box([1.6, 0.8, 0.8], PICO.red, [0, 0.4, 0]));
  body.add(box([1.66, 0.08, 0.86], PICO.darkPurple, [0, 0.04, 0]));
  // 蓋を開けた時に見える中の暗がり
  body.add(box([1.48, 0.02, 0.68], PICO.black, [0, 0.805, 0]));
  body.add(box([0.14, 0.2, 0.05], PICO.lightGray, [-0.5, 0.72, 0.41]));
  body.add(box([0.14, 0.2, 0.05], PICO.lightGray, [0.5, 0.72, 0.41]));

  const screwdriver = new Group();
  screwdriver.position.set(0.3, 0.02, 0.05);
  screwdriver.add(box([0.06, 0.34, 0.06], PICO.lightGray, [0, 0.17, 0]));
  screwdriver.add(box([0.2, 0.42, 0.2], PICO.yellow, [0, 0.55, 0]));
  body.add(screwdriver);

  // 蓋は奥の辺を軸に開く
  const lid = new Group();
  lid.position.set(0, 0.8, -0.43);
  lid.add(box([1.66, 0.2, 0.86], PICO.red, [0, 0.1, 0.43]));
  lid.add(box([0.08, 0.16, 0.08], PICO.darkGray, [-0.36, 0.28, 0.43]));
  lid.add(box([0.08, 0.16, 0.08], PICO.darkGray, [0.36, 0.28, 0.43]));
  lid.add(box([0.8, 0.08, 0.12], PICO.darkGray, [0, 0.38, 0.43]));
  body.add(lid);

  const camera = iconCamera([0, 1.5, 4.4], [0, 0.2, 0]);
  const hover = createHoverClock();
  let time = 0;

  return {
    root,
    camera,
    update(dt, active, reducedMotion) {
      time += dt;
      const moving = hover.update(dt, active);
      const blend = hover.blend;
      const t = hover.time;

      const float = reducedMotion ? 0 : Math.sin(time * 1.8) * 0.07;
      const hop = Math.abs(Math.sin(t * 7)) * 0.08 * blend;
      root.position.y = float + hop;
      root.rotation.y = REST_YAW + Math.sin(t * 3.2) * 0.3 * blend;
      root.rotation.z = Math.sin(t * 7) * 0.04 * blend;

      lid.rotation.x = LID_OPEN * smoothstep(blend * 1.4) + Math.sin(t * 9) * 0.12 * blend;
      screwdriver.position.y = 0.02 + 0.8 * smoothstep(blend * 1.6 - 0.4);
      screwdriver.rotation.z = Math.sin(t * 5) * 0.25 * blend;

      return moving || !reducedMotion;
    },
  };
}
