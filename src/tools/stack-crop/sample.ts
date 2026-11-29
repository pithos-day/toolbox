import type { Layer } from './render';

const WIDTH = 960;
const HEIGHT = 640;

/** 同じ景色を少しずらして描いた見本の画像。variant では窓の色と木が変わる。 */
function drawScene(dx: number, dy: number, zoom: number, variant: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const g = canvas.getContext('2d');
  if (!g) return canvas;

  const sky = g.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, '#7fb6e6');
  sky.addColorStop(1, '#e8f1f8');
  g.fillStyle = sky;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  g.translate(WIDTH / 2 + dx, HEIGHT / 2 + dy);
  g.scale(zoom, zoom);
  g.translate(-WIDTH / 2, -HEIGHT / 2);

  g.fillStyle = '#ffd84a';
  g.beginPath();
  g.arc(760, 140, 56, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#5d7a94';
  g.beginPath();
  for (const [x, y] of [
    [-100, 460],
    [260, 170],
    [520, 420],
    [700, 260],
    [1100, 520],
    [1100, 700],
    [-100, 700],
  ] as const) {
    g.lineTo(x, y);
  }
  g.fill();
  g.fillStyle = '#3f6b4a';
  g.fillRect(-100, 470, 1200, 300);

  g.fillStyle = '#f3efe6';
  g.fillRect(360, 380, 200, 140);
  g.fillStyle = '#b5473a';
  g.beginPath();
  g.moveTo(340, 385);
  g.lineTo(460, 300);
  g.lineTo(580, 385);
  g.fill();
  g.fillStyle = '#2b3a4a';
  g.fillRect(440, 450, 40, 70);
  g.fillStyle = variant ? '#ffd84a' : '#9cc3e0';
  g.fillRect(385, 410, 40, 34);
  g.fillRect(495, 410, 40, 34);

  if (variant) {
    g.fillStyle = '#2f5a3a';
    g.beginPath();
    g.arc(660, 430, 46, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#5a3d2b';
    g.fillRect(652, 460, 16, 60);
  }
  return canvas;
}

export function sampleLayers(): { a: Layer; b: Layer } {
  const size = { width: WIDTH, height: HEIGHT };
  return {
    a: { image: drawScene(0, 0, 1, false), size, name: 'sample-a.png' },
    b: { image: drawScene(26, -18, 1.04, true), size, name: 'sample-b.png' },
  };
}
