import type { Placement, Rect, Size } from './geometry';

export interface Layer {
  readonly image: CanvasImageSource;
  readonly size: Size;
  readonly name: string;
}

export type ExportFormat = 'png' | 'jpeg' | 'webp';

/** ctx の座標系を、B の中心を原点にした B の座標系に変える。 */
export function applyPlacement(ctx: CanvasRenderingContext2D, placement: Placement): void {
  ctx.translate(placement.cx, placement.cy);
  ctx.rotate((placement.rotation * Math.PI) / 180);
  ctx.scale(placement.flip ? -placement.scale : placement.scale, placement.scale);
}

export function drawPlaced(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  placement: Placement,
): void {
  applyPlacement(ctx, placement);
  ctx.drawImage(layer.image, -layer.size.width / 2, -layer.size.height / 2);
}

interface CropOptions {
  crop: Rect;
  /** 書き出しの倍率。1 なら A の画素と同じ大きさ。 */
  factor: number;
  format: ExportFormat;
  /** B のときだけ渡す。A はそのまま切り抜く。 */
  placement?: Placement;
}

/** A の座標で決めた範囲を、1 枚の画像から切り抜いて canvas に描く。 */
export function renderCrop(
  layer: Layer,
  { crop, factor, format, placement }: CropOptions,
  target: HTMLCanvasElement = document.createElement('canvas'),
): HTMLCanvasElement {
  target.width = Math.max(1, Math.round(crop.w * factor));
  target.height = Math.max(1, Math.round(crop.h * factor));
  const ctx = target.getContext('2d');
  if (!ctx) return target;
  ctx.imageSmoothingQuality = 'high';
  // JPEG は透明を扱えないので、透明な部分を白にする
  if (format === 'jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, target.width, target.height);
  }
  ctx.scale(target.width / crop.w, target.height / crop.h);
  ctx.translate(-crop.x, -crop.y);
  if (placement) drawPlaced(ctx, layer, placement);
  else ctx.drawImage(layer.image, 0, 0);
  return target;
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: ExportFormat,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, `image/${format}`, quality));
}

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

/** 元のファイル名に suffix を足して、書き出すファイル名を作る。ブラウザが形式に対応していなければ PNG になる。 */
export function outputFileName(name: string, blob: Blob, suffix: string): string {
  const base = (name || 'image').replace(/\.[^.]+$/, '');
  return `${base}_${suffix}.${EXTENSIONS[blob.type] ?? 'png'}`;
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** File を画像として読み込む。読めなければ例外にする。 */
export function loadImageFile(file: File): Promise<Layer> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({
        image,
        size: { width: image.naturalWidth, height: image.naturalHeight },
        name: file.name,
      });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`この画像は読み込めませんでした（${file.name}）`));
    };
    image.src = url;
  });
}
