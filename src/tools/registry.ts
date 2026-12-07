import type { Component } from 'vue';
import type { IconName } from '../components/PixelIcon.vue';

export interface Tool {
  /** URL に使う ID（/tools/<id>）。 */
  readonly id: string;
  readonly name: string;
  readonly icon: IconName;
  /** ツールの画面。まだないツールは工事中の表示になる。 */
  readonly component?: () => Promise<Component>;
}

export const tools: readonly Tool[] = [
  {
    id: 'stack-crop',
    name: '重ねてクロップ',
    icon: 'scissors',
    component: () => import('./stack-crop/StackCrop.vue'),
  },
  {
    id: 'easy-mosaic',
    name: 'かんたんモザイク',
    icon: 'noise-cube',
    component: () => import('./easy-mosaic/EasyMosaic.vue'),
  },
  {
    id: 'random-number',
    name: '乱数作成',
    icon: 'number-dials',
    component: () => import('./random-number/RandomNumber.vue'),
  },
];

export function findTool(id: string): Tool | undefined {
  return tools.find((tool) => tool.id === id);
}
