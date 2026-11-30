import { clamp, type Rect } from '../stack-crop/geometry';
import type { ExportFormat, Layer } from '../stack-crop/render';
import { blur, blurMargin, pixelate } from './effects';

export type EffectKind = 'pixelate' | 'blur' | 'fill';

export interface Effect {
  kind: EffectKind;
  /** モザイクならマスの大きさ、ぼかしなら半径（どちらも画像の px）。塗りつぶしでは使わない。 */
  strength: number;
  /** 塗りつぶしの色（#rrggbb）。 */
  color: string;
}

export interface Region extends Effect {
  readonly id: number;
  /** 画像の画素座標で、常に整数。 */
  rect: Rect;
}

function applyEffect(ctx: CanvasRenderingContext2D, region: Region): void {
  const { rect, kind, strength } = region;
  if (kind === 'fill') {
    ctx.fillStyle = region.color;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    return;
  }
  if (kind === 'pixelate') {
    const pixels = ctx.getImageData(rect.x, rect.y, rect.w, rect.h);
    pixelate(pixels, { x: 0, y: 0, w: rect.w, h: rect.h }, strength);
    ctx.putImageData(pixels, rect.x, rect.y);
    return;
  }
  // ぼかしは範囲の外の色も読んで、縁が不自然に切れないようにする
  const margin = blurMargin(strength);
  const left = clamp(rect.x - margin, 0, ctx.canvas.width);
  const top = clamp(rect.y - margin, 0, ctx.canvas.height);
  const right = clamp(rect.x + rect.w + margin, 0, ctx.canvas.width);
  const bottom = clamp(rect.y + rect.h + margin, 0, ctx.canvas.height);
  const area = { x: left, y: top, w: right - left, h: bottom - top };
  const shrink = Math.sqrt((area.w * area.h) / BLUR_BUDGET);
  if (shrink > 1) {
    blurShrunk(ctx, rect, area, strength, shrink);
    return;
  }
  const pixels = ctx.getImageData(area.x, area.y, area.w, area.h);
  blur(pixels, { x: rect.x - left, y: rect.y - top, w: rect.w, h: rect.h }, strength);
  ctx.putImageData(pixels, left, top);
}

/** ぼかしの計算は面積に比例するので、これより広い時は縮小してからぼかす（画素数）。 */
const BLUR_BUDGET = 360_000;

/** area を 1/shrink に縮めてぼかし、拡大して rect の内側だけに描き戻す。強くぼかすので粗さは目立たない。 */
function blurShrunk(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  area: Rect,
  strength: number,
  shrink: number,
): void {
  const small = document.createElement('canvas');
  small.width = Math.max(1, Math.round(area.w / shrink));
  small.height = Math.max(1, Math.round(area.h / shrink));
  const smallCtx = small.getContext('2d', { willReadFrequently: true });
  if (!smallCtx) return;
  smallCtx.imageSmoothingQuality = 'high';
  smallCtx.drawImage(ctx.canvas, area.x, area.y, area.w, area.h, 0, 0, small.width, small.height);
  const pixels = smallCtx.getImageData(0, 0, small.width, small.height);
  blur(pixels, { x: 0, y: 0, w: small.width, h: small.height }, strength / shrink);
  smallCtx.putImageData(pixels, 0, 0);

  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  // 半透明の結果に元の画像が透けないよう、先に消す
  ctx.clearRect(rect.x, rect.y, rect.w, rect.h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, small.width, small.height, area.x, area.y, area.w, area.h);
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
