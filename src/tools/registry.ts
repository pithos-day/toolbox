import { createNoiseCube } from '../icons/models/noise-cube';
import { createScissors } from '../icons/models/scissors';
import type { IconFactory } from '../icons/types';

export interface Tool {
  /** URL に使う ID（/#/tools/<id>）。 */
  readonly id: string;
  readonly name: string;
  readonly icon: IconFactory;
}

// 中身はまだないので、名前はアイコンから付けた仮のもの。
export const tools: readonly Tool[] = [
  { id: 'scissors', name: 'Scissors', icon: createScissors },
  { id: 'noise-cube', name: 'Noise Cube', icon: createNoiseCube },
];

export function findTool(id: string): Tool | undefined {
  return tools.find((tool) => tool.id === id);
}
