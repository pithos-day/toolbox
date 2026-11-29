import { ExtrudeGeometry, Group, Shape, TorusGeometry } from 'three';
import { createHoverClock } from '../motion';
import { PICO } from '../palette';
import type { IconModel } from '../types';
import { box, iconCamera, solid } from './parts';

const REST_OPEN = 0.3;
const PAPER_LEFT = 0.15;
const SLIT_END = 0.5;
const PAPER_RIGHT = 1.3;
const STRIP_GAP = 0.02;
const PAPER_THICKNESS = 0.02;

/** 刃と持ち手の片側。sign で上下を反転する。 */
function createBlade(sign: 1 | -1): Group {
  const points: [number, number][] = [
    [1.1, 0],
    [0.95, 0.08],
    [0.4, 0.14],
    [0, 0.1],
    [-0.42, -0.06],
    [-0.5, -0.15],
    [-0.4, -0.17],
    [-0.05, -0.05],
    [0.1, 0],
  ];
  const shape = new Shape();
  for (const [index, [x, y]] of points.entries()) {
    if (index === 0) shape.moveTo(x, y * sign);
    else shape.lineTo(x, y * sign);
  }
  const geometry = new ExtrudeGeometry(shape, {
    depth: 0.05,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geometry.translate(0, 0, -0.025);

  const blade = new Group();
  blade.add(solid(geometry, PICO.lightGray));
  const ring = solid(new TorusGeometry(0.17, 0.055, 4, 8), PICO.blue);
  ring.position.set(-0.64, -0.26 * sign, 0);
  blade.add(ring);
  blade.position.z = 0.03 * sign;
  return blade;
}

interface Sheet {
  readonly group: Group;
  readonly strips: Group[];
}

/** 切り込みの入った紙。切り込みより手前の 2 枚の帯は、根元を軸に曲がる。 */
function createSheet(color: number, halfDepth: number, left: number): Sheet {
  const group = new Group();
  group.add(
    box([PAPER_RIGHT - SLIT_END, PAPER_THICKNESS, halfDepth * 2], color, [
      (SLIT_END + PAPER_RIGHT) / 2,
      0,
      0,
    ]),
  );
  const strips: Group[] = [];
  for (const side of [1, -1]) {
    const hinge = new Group();
    const depth = halfDepth - STRIP_GAP;
    hinge.position.set(SLIT_END, 0, side * (STRIP_GAP + depth / 2));
    hinge.add(
      box([SLIT_END - left, PAPER_THICKNESS, depth], color, [-(SLIT_END - left) / 2, 0, 0]),
    );
    group.add(hinge);
    strips.push(hinge);
  }
  return { group, strips };
}

/** 2 枚重ねの紙を切っているハサミ。hover でチョキチョキ切る。 */
export function createScissors(): IconModel {
  const root = new Group();
  const scene = new Group();
  scene.position.x = -0.3;
  root.add(scene);

  const top = createSheet(PICO.white, 0.4, PAPER_LEFT);
  top.group.position.y = 0.012;
  const bottom = createSheet(PICO.pink, 0.48, PAPER_LEFT + 0.1);
  bottom.group.position.set(0.1, -0.012, 0);
  scene.add(top.group, bottom.group);

  const scissors = new Group();
  const upper = createBlade(1);
  const lower = createBlade(-1);
  const pin = solid(new TorusGeometry(0.03, 0.03, 3, 6), PICO.darkGray);
  pin.position.z = 0.07;
  scissors.add(upper, lower, pin);
  scene.add(scissors);

  root.rotation.set(0, -0.3, 0);
  const camera = iconCamera([0, 1.65, 3.2], [0, -0.1, 0]);
  const hover = createHoverClock();

  return {
    root,
    camera,
    update(dt, active) {
      const moving = hover.update(dt, active);
      const blend = hover.blend;
      const snip = 0.5 + 0.5 * Math.cos(hover.time * 9);
      const open = REST_OPEN + (0.03 + 0.4 * snip - REST_OPEN) * blend;
      upper.rotation.z = open;
      lower.rotation.z = -open;
      scissors.position.x = Math.sin(hover.time * 9) * 0.04 * blend;

      const curl = 0.05 + 0.25 * open;
      for (const strip of top.strips) strip.rotation.z = -curl;
      for (const strip of bottom.strips) strip.rotation.z = curl;
      return moving;
    },
  };
}
