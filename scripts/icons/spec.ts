import type { Camera } from './raster.ts';
import type { SceneNode } from './scene.ts';

/**
 * idle: 普段のループ（1 コマなら止まった絵）
 * intro: hover した直後に 1 回だけ流すコマ
 * loop: intro のあと、hover している間くり返すコマ
 */
export type Phase = 'idle' | 'intro' | 'loop';

export interface IconSpec {
  /** 出力するファイル名（src/assets/icons/<name>.png） */
  readonly name: string;
  /** 1 コマの 1 辺（px） */
  readonly size: number;
  readonly fps: number;
  readonly camera: Camera;
  readonly frames: Readonly<Record<Phase, number>>;
  /**
   * 1 コマ分のシーンを作る。
   * @param t idle / loop はループの位置（0 以上 1 未満）、intro は進み具合（0 より大きく 1 以下）
   * @param frame ストリップ全体での通し番号。乱数の種に使う
   */
  build(phase: Phase, t: number, frame: number): SceneNode;
}
