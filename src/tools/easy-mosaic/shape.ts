import type { Point, Rect } from '../stack-crop/geometry.ts';

/** 四角か、rect に内接する楕円か。 */
export type Shape = 'rect' | 'ellipse';

/** p が範囲の形の内側にあるか。楕円は rect に内接するものとして測る。 */
export function insideShape(shape: Shape, rect: Rect, p: Point): boolean {
  if (shape === 'rect') {
    return p.x > rect.x && p.x < rect.x + rect.w && p.y > rect.y && p.y < rect.y + rect.h;
  }
  const rx = rect.w / 2;
  const ry = rect.h / 2;
  if (rx <= 0 || ry <= 0) return false;
  const nx = (p.x - rect.x - rx) / rx;
  const ny = (p.y - rect.y - ry) / ry;
  return nx * nx + ny * ny < 1;
}

/** start から p までのドラッグを、縦横の同じ正方形にそろえた時のもう一方の角。 */
export function squareCorner(start: Point, p: Point): Point {
  const side = Math.max(Math.abs(p.x - start.x), Math.abs(p.y - start.y));
  return {
    x: start.x + (p.x < start.x ? -side : side),
    y: start.y + (p.y < start.y ? -side : side),
  };
}
