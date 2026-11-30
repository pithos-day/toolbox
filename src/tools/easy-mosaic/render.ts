import { clamp, type Rect } from '../stack-crop/geometry';
import type { ExportFormat, Layer } from '../stack-crop/render';
import { blur, blurMargin, pixelate } from './effects';
import type { Shape } from './shape';

export type EffectKind = 'pixelate' | 'blur' | 'fill';

export interface Effect {
  kind: EffectKind;
  /** モザイクならマスの大きさ、ぼかしなら半径（どちらも画像の px）。塗りつぶしでは使わない。 */
  strength: number;
  /** 塗りつぶしの色（#rrggbb）。 */
  color: string;
  shape: Shape;
}

export interface Region extends Effect {
  readonly id: number;
  /** 画像の画素座標で、常に整数。楕円の時は外接する四角。 */
  rect: Rect;
}

/** 範囲の形をパスにする。stroke や clip の前に呼ぶ。 */
export function traceShape(ctx: CanvasRenderingContext2D, shape: Shape, rect: Rect): void {
  ctx.beginPath();
  if (shape === 'ellipse') {
    ctx.ellipse(
      rect.x + rect.w / 2,
      rect.y + rect.h / 2,
      rect.w / 2,
      rect.h / 2,
      0,
      0,
      Math.PI * 2,
    );
  } else {
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
  }
}

/** 効果をかけた画素を描いた canvas と、それを置く場所（画像の座標）。 */
interface Patch {
  canvas: HTMLCanvasElement;
  at: Rect;
}

function canvasOf(pixels: ImageData): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = pixels.width;
  canvas.height = pixels.height;
  canvas.getContext('2d')?.putImageData(pixels, 0, 0);
  return canvas;
}

/** ぼかしの計算は面積に比例するので、これより広い時は縮小してからぼかす（画素数）。 */
const BLUR_BUDGET = 360_000;

function pixelatePatch(ctx: CanvasRenderingContext2D, rect: Rect, strength: number): Patch {
  const pixels = ctx.getImageData(rect.x, rect.y, rect.w, rect.h);
  pixelate(pixels, { x: 0, y: 0, w: rect.w, h: rect.h }, strength);
  return { canvas: canvasOf(pixels), at: rect };
}

/**
 * ぼかしは範囲の外の色も読んで、縁が不自然に切れないようにする。
 * 読む範囲が広い時は 1/shrink に縮めてぼかす。強くぼかすので粗さは目立たない。
 */
function blurPatch(ctx: CanvasRenderingContext2D, rect: Rect, strength: number): Patch {
  const margin = blurMargin(strength);
  const left = clamp(rect.x - margin, 0, ctx.canvas.width);
  const top = clamp(rect.y - margin, 0, ctx.canvas.height);
  const right = clamp(rect.x + rect.w + margin, 0, ctx.canvas.width);
  const bottom = clamp(rect.y + rect.h + margin, 0, ctx.canvas.height);
  const area = { x: left, y: top, w: right - left, h: bottom - top };
  const shrink = Math.sqrt((area.w * area.h) / BLUR_BUDGET);
  if (shrink <= 1) {
    const pixels = ctx.getImageData(area.x, area.y, area.w, area.h);
    blur(pixels, { x: rect.x - left, y: rect.y - top, w: rect.w, h: rect.h }, strength);
    return { canvas: canvasOf(pixels), at: area };
  }
  const small = document.createElement('canvas');
  small.width = Math.max(1, Math.round(area.w / shrink));
  small.height = Math.max(1, Math.round(area.h / shrink));
  const smallCtx = small.getContext('2d', { willReadFrequently: true });
  if (!smallCtx) return { canvas: small, at: area };
  smallCtx.imageSmoothingQuality = 'high';
  smallCtx.drawImage(ctx.canvas, area.x, area.y, area.w, area.h, 0, 0, small.width, small.height);
  const pixels = smallCtx.getImageData(0, 0, small.width, small.height);
  blur(pixels, { x: 0, y: 0, w: small.width, h: small.height }, strength / shrink);
  smallCtx.putImageData(pixels, 0, 0);
  return { canvas: small, at: area };
}

/** 効果を、範囲の形で切り抜いて描く。 */
function applyEffect(ctx: CanvasRenderingContext2D, region: Region): void {
  const { rect, kind, strength } = region;
  const patch =
    kind === 'fill'
      ? undefined
      : kind === 'pixelate'
        ? pixelatePatch(ctx, rect, strength)
        : blurPatch(ctx, rect, strength);
  ctx.save();
  traceShape(ctx, region.shape, rect);
  ctx.clip();
  if (patch) {
    // 半透明の結果に元の画像が透けないよう、先に消す
    ctx.clearRect(rect.x, rect.y, rect.w, rect.h);
    ctx.imageSmoothingQuality = 'high';
    const { canvas, at } = patch;
    ctx.drawImage(canvas, 0, 0, canvas.width, canvas.height, at.x, at.y, at.w, at.h);
  } else {
    ctx.fillStyle = region.color;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  }
  ctx.restore();
}

/** 元の画像に、範囲を並び順（後ろほど上）にかけた結果を target に描く。 */
export function renderMosaic(
  layer: Layer,
  regions: readonly Region[],
  target: HTMLCanvasElement,
): void {
  if (target.width !== layer.size.width) target.width = layer.size.width;
  if (target.height !== layer.size.height) target.height = layer.size.height;
  const ctx = target.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(layer.image, 0, 0);
  for (const region of regions) {
    if (region.rect.w > 0 && region.rect.h > 0) applyEffect(ctx, region);
  }
}

/** 書き出し用の canvas。JPEG は透明を扱えないので、透明な部分を白にする。 */
export function exportCanvas(result: HTMLCanvasElement, format: ExportFormat): HTMLCanvasElement {
  const output = document.createElement('canvas');
  output.width = result.width;
  output.height = result.height;
  const ctx = output.getContext('2d');
  if (!ctx) return output;
  if (format === 'jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, output.width, output.height);
  }
  ctx.drawImage(result, 0, 0);
  return output;
}
