import type { IconName } from './components/PixelIcon.vue';
import type { Tool } from './tools/registry';

const SITE_NAME = 'Toolbox';

// favicon は scripts/icons/generate.ts がアイコンの普段の絵から作る。
const favicons = import.meta.glob<string>('./assets/icons/favicons/*.png', {
  eager: true,
  import: 'default',
});

function setFavicon(icon: IconName): void {
  const href = favicons[`./assets/icons/favicons/${icon}.png`];
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (href && link) link.href = href;
}

/** ツールのページではタブのタイトルと favicon をそのツールのものにする。 */
export function updateHead(tool: Tool | undefined): void {
  document.title = tool?.name ?? SITE_NAME;
  setFavicon(tool?.icon ?? 'toolbox');
}
