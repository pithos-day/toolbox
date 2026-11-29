import type { IconName } from '../components/PixelIcon.vue';

export interface Tool {
  /** URL に使う ID（/#/tools/<id>）。 */
  readonly id: string;
  readonly name: string;
  readonly icon: IconName;
}

export const tools: readonly Tool[] = [
  { id: 'stack-crop', name: '重ねてクロップ', icon: 'scissors' },
  { id: 'easy-mosaic', name: 'かんたんモザイク', icon: 'noise-cube' },
];

export function findTool(id: string): Tool | undefined {
  return tools.find((tool) => tool.id === id);
}
