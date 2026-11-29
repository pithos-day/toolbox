import { type Material, Mesh, type Object3D, Scene, type Texture, WebGLRenderer } from 'three';
import { quantize } from './palette';
import type { IconFactory, IconModel } from './types';

/** 昔のゲームっぽさを出すため、アニメーションは 20fps に落とす。 */
const FRAME_SECONDS = 1 / 20;

interface Entry {
  readonly ctx: CanvasRenderingContext2D;
  readonly model: IconModel;
  readonly scene: Scene;
  readonly width: number;
  readonly height: number;
  active: boolean;
  animating: boolean;
}

export interface IconHandle {
  setActive(active: boolean): void;
  dispose(): void;
}

const entries = new Set<Entry>();
const reducedMotionQuery =
  typeof window === 'undefined' ? undefined : window.matchMedia('(prefers-reduced-motion: reduce)');

// WebGL のコンテキスト数には上限があるので、レンダラーは 1 個だけ作り、
// 描いた結果を各アイコンの 2D canvas に写す。
let renderer: WebGLRenderer | undefined;
let frameId: number | undefined;
let lastStep = 0;

function getRenderer(): WebGLRenderer {
  if (!renderer) {
    renderer = new WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);
  }
  return renderer;
}

function draw(entry: Entry): void {
  const gl = getRenderer();
  gl.setSize(entry.width, entry.height, false);
  gl.render(entry.scene, entry.model.camera);
  entry.ctx.clearRect(0, 0, entry.width, entry.height);
  entry.ctx.drawImage(gl.domElement, 0, 0);
  const image = entry.ctx.getImageData(0, 0, entry.width, entry.height);
  quantize(image);
  entry.ctx.putImageData(image, 0, 0);
}

function step(now: number): void {
  frameId = undefined;
  if (now - lastStep >= FRAME_SECONDS * 1000) {
    lastStep = now;
    const reducedMotion = reducedMotionQuery?.matches ?? false;
    for (const entry of entries) {
      if (!entry.active && !entry.animating) continue;
      entry.animating = entry.model.update(FRAME_SECONDS, entry.active, reducedMotion);
      draw(entry);
    }
  }
  requestLoop();
}

function requestLoop(): void {
  if (frameId !== undefined) return;
  const needsFrame = [...entries].some((entry) => entry.active || entry.animating);
  if (needsFrame) {
    frameId = requestAnimationFrame(step);
  }
}

function disposeObject(root: Object3D): void {
  const textures = new Set<Texture>();
  const materials = new Set<Material>();
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    const list: Material[] = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of list) {
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value && typeof value === 'object' && 'isTexture' in value) textures.add(value);
      }
      if ('uniforms' in material && material.uniforms && typeof material.uniforms === 'object') {
        for (const uniform of Object.values(
          material.uniforms as Record<string, { value: unknown }>,
        )) {
          const value = uniform.value;
          if (value && typeof value === 'object' && 'isTexture' in value)
            textures.add(value as Texture);
        }
      }
    }
  });
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
}

const noopHandle: IconHandle = { setActive() {}, dispose() {} };

/** canvas にアイコンを描き、フレームループに登録する。 */
export function mountIcon(canvas: HTMLCanvasElement, factory: IconFactory): IconHandle {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return noopHandle;
  try {
    getRenderer();
  } catch {
    // WebGL が使えない環境では、アイコンを描かずにラベルだけ見せる。
    return noopHandle;
  }

  const model = factory();
  const scene = new Scene();
  scene.add(model.root);
  const entry: Entry = {
    ctx,
    model,
    scene,
    width: canvas.width,
    height: canvas.height,
    active: false,
    animating: false,
  };
  entries.add(entry);
  entry.animating = model.update(0, false, reducedMotionQuery?.matches ?? false);
  draw(entry);
  requestLoop();

  return {
    setActive(active) {
      if (entry.active === active) return;
      entry.active = active;
      entry.animating = true;
      requestLoop();
    },
    dispose() {
      entries.delete(entry);
      disposeObject(model.root);
    },
  };
}
