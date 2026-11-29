import type { Object3D, PerspectiveCamera } from 'three';

/** ランチャーに並べる 3D アイコン 1 個分のモデル。 */
export interface IconModel {
  readonly root: Object3D;
  readonly camera: PerspectiveCamera;
  /**
   * 1 フレーム分だけ動かす。
   * @param active カーソルが乗っている、またはフォーカスがある
   * @returns まだ動き続けるなら true（止まっていれば描画を省ける）
   */
  update(dt: number, active: boolean, reducedMotion: boolean): boolean;
}

export type IconFactory = () => IconModel;
