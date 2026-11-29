export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

/** 切り抜く範囲。A の画素座標で、常に整数。 */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** B を A の上に置く変形。中心の位置・拡大率・回転（度）・左右反転。 */
export interface Placement {
  cx: number;
  cy: number;
  scale: number;
  rotation: number;
  flip: boolean;
}

export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function fullRect({ width, height }: Size): Rect {
  return { x: 0, y: 0, w: width, h: height };
}

/** 2 つの角から範囲を作る。向きを揃え、整数にして、画像の内側に収める（最小 1px）。 */
export function rectFromCorners(
  left: number,
  top: number,
  right: number,
  bottom: number,
  bounds: Size,
): Rect {
  let [l, t, r, b] = [left, top, right, bottom];
  if (r < l) [l, r] = [r, l];
  if (b < t) [t, b] = [b, t];
  l = clamp(Math.round(l), 0, bounds.width - 1);
  t = clamp(Math.round(t), 0, bounds.height - 1);
  r = clamp(Math.round(r), l + 1, bounds.width);
  b = clamp(Math.round(b), t + 1, bounds.height);
  return { x: l, y: t, w: r - l, h: b - t };
}

/** 範囲を大きさを変えずに動かす。画像の外にははみ出さない。 */
export function moveRect(rect: Rect, dx: number, dy: number, bounds: Size): Rect {
  return {
    ...rect,
    x: Math.round(clamp(rect.x + dx, 0, bounds.width - rect.w)),
    y: Math.round(clamp(rect.y + dy, 0, bounds.height - rect.h)),
  };
}

export function handlePoints({ x, y, w, h }: Rect): Record<Handle, Point> {
  return {
    nw: { x, y },
    n: { x: x + w / 2, y },
    ne: { x: x + w, y },
    e: { x: x + w, y: y + h / 2 },
    se: { x: x + w, y: y + h },
    s: { x: x + w / 2, y: y + h },
    sw: { x, y: y + h },
    w: { x, y: y + h / 2 },
  };
}

/** p が範囲のハンドルか内側に当たるか。tolerance は画像の画素単位。 */
export function hitTest(rect: Rect, p: Point, tolerance: number): Handle | 'inside' | undefined {
  for (const [handle, point] of Object.entries(handlePoints(rect)) as [Handle, Point][]) {
    if (Math.abs(p.x - point.x) < tolerance && Math.abs(p.y - point.y) < tolerance) return handle;
  }
  const inside = p.x > rect.x && p.x < rect.x + rect.w && p.y > rect.y && p.y < rect.y + rect.h;
  return inside ? 'inside' : undefined;
}

/** ハンドルをつかんで範囲の辺を動かす。 */
export function resizeRect(rect: Rect, handle: Handle, dx: number, dy: number, bounds: Size): Rect {
  let [l, t, r, b] = [rect.x, rect.y, rect.x + rect.w, rect.y + rect.h];
  if (handle.includes('w')) l += dx;
  if (handle.includes('e')) r += dx;
  if (handle.includes('n')) t += dy;
  if (handle.includes('s')) b += dy;
  return rectFromCorners(l, t, r, b, bounds);
}

/** 回転した B を囲む矩形と A が重なる部分。重ならなければ undefined。 */
export function overlapRect(placement: Placement, b: Size, a: Size): Rect | undefined {
  const theta = (placement.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(theta));
  const sin = Math.abs(Math.sin(theta));
  const halfW = ((b.width * cos + b.height * sin) * placement.scale) / 2;
  const halfH = ((b.width * sin + b.height * cos) * placement.scale) / 2;
  const left = Math.ceil(Math.max(0, placement.cx - halfW));
  const top = Math.ceil(Math.max(0, placement.cy - halfH));
  const right = Math.floor(Math.min(a.width, placement.cx + halfW));
  const bottom = Math.floor(Math.min(a.height, placement.cy + halfH));
  if (right - left < 1 || bottom - top < 1) return undefined;
  return { x: left, y: top, w: right - left, h: bottom - top };
}
