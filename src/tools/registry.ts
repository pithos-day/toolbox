import type { IconName } from '../components/PixelIcon.vue';

export interface Tool {
  /** URL に使う ID（/#/tools/<id>）。 */
  readonly id: string;
  readonly name: string;
  readonly icon: IconName;
}

// 中身はまだないので、名前はアイコンから付けた仮のもの。
export const tools: readonly Tool[] = [
  { id: 'scissors', name: 'Scissors', icon: 'scissors' },
  { id: 'noise-cube', name: 'Noise Cube', icon: 'noise-cube' },
];

export function findTool(id: string): Tool | undefined {
  return tools.find((tool) => tool.id === id);
}
