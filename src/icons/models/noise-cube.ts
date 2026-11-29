import { BoxGeometry, DataTexture, Group, NearestFilter, RGBAFormat } from 'three';
import { approach, createHoverClock, isSettled } from '../motion';
import { PICO } from '../palette';
import type { IconModel } from '../types';
import { iconCamera, solid } from './parts';

const TEXTURE_SIZE = 8;
const CELL = 0.5;
const REST_YAW = -Math.PI / 4;
const TURN = Math.PI * 2;

function createNoiseTexture(): DataTexture {
  const texture = new DataTexture(
    new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * 4),
    TEXTURE_SIZE,
    TEXTURE_SIZE,
    RGBAFormat,
  );
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  fillNoise(texture);
  return texture;
}

function fillNoise(texture: DataTexture): void {
  const data = texture.image.data;
  if (!data) return;
  for (let i = 0; i < data.length; i += 4) {
    // 暗くなりすぎないよう、明るい側に寄せる
    const value = 70 + Math.random() * 185;
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
    data[i + 3] = 255;
  }
  texture.needsUpdate = true;
}

/** ホワイトノイズの 2x2x2 のキューブから、手前の角が 1 個欠けている。hover で回って砂嵐が動く。 */
export function createNoiseCube(): IconModel {
  const root = new Group();
  const textures = [createNoiseTexture(), createNoiseTexture(), createNoiseTexture()];
  let index = 0;
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      for (const z of [-1, 1]) {
        if (x === 1 && y === 1 && z === 1) continue;
        const texture = textures[index++ % textures.length];
        const cell = solid(new BoxGeometry(CELL, CELL, CELL), PICO.white, texture);
        cell.position.set((x * CELL) / 2, (y * CELL) / 2, (z * CELL) / 2);
        root.add(cell);
      }
    }
  }

  const camera = iconCamera([0, 1.9, 3.3], [0, 0, 0]);
  const hover = createHoverClock(5);
  let spin = 0;

  return {
    root,
    camera,
    update(dt, active) {
      const tilting = hover.update(dt, active);
      let spinning = active;
      if (active) {
        spin += dt * 2.4;
        for (const texture of textures) fillNoise(texture);
      } else {
        // hover を外したら、近い方の 1 回転ぶんの位置まで回して止める
        const rest = Math.ceil(spin / TURN) * TURN;
        spin = approach(spin, rest, dt, 5);
        spinning = !isSettled(spin, rest);
        if (!spinning) spin = 0;
      }
      root.rotation.y = REST_YAW + spin;
      root.rotation.x = Math.sin(hover.time * 2) * 0.2 * hover.blend;
      return tilting || spinning;
    },
  };
}
