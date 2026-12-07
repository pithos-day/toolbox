/**
 * picoCAD 風の 3D アイコンを描いて、コマを横に並べた PNG と、再生用の manifest.json、
 * アイコンごとの favicon（favicons/<name>.png）を書き出す。
 *
 *   node scripts/icons/generate.ts          生成する
 *   node scripts/icons/generate.ts --check  生成済みのファイルが最新か検証する
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { noiseCube } from './models/noise-cube.ts';
import { numberDials } from './models/number-dials.ts';
import { scissors } from './models/scissors.ts';
import { toolbox } from './models/toolbox.ts';
import { quantize } from './palette.ts';
import { encodePng } from './png.ts';
import { type Image, render } from './raster.ts';
import { flatten } from './scene.ts';
import type { IconSpec, Phase } from './spec.ts';

const OUTPUT = path.resolve(import.meta.dirname, '../../src/assets/icons');
const ICONS: readonly IconSpec[] = [toolbox, scissors, noiseCube, numberDials];
const PHASES: readonly Phase[] = ['idle', 'intro', 'loop'];

interface Range {
  start: number;
  count: number;
}

type ManifestEntry = { size: number; fps: number; frames: number } & Record<Phase, Range>;

/** 輪郭線（1px）を描く余白を含めて、コマの端から空けておく幅。 */
const MIN_MARGIN = 2;

/** 不透明な画素がコマの端に近すぎないか確かめる。近すぎると表示で切れて見える。 */
function assertMargin(image: Image, label: string): void {
  const { width, height, data } = image;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[(y * width + x) * 4 + 3]) continue;
      const margin = Math.min(x, y, width - 1 - x, height - 1 - y);
      if (margin < MIN_MARGIN) {
        throw new Error(
          `${label}: (${x}, ${y}) is ${margin}px from the edge; move the camera back`,
        );
      }
    }
  }
}

function phaseTime(phase: Phase, index: number, count: number): number {
  return phase === 'intro' ? (index + 1) / count : index / count;
}

/** 不透明な画素を囲む正方形で切り抜く。favicon が小さく表示されても絵が潰れないよう、余白を詰める。 */
function cropSquare(image: Image, x0: number, frameSize: number): Image {
  let left = frameSize;
  let top = frameSize;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < frameSize; y++) {
    for (let x = 0; x < frameSize; x++) {
      if (!image.data[(y * image.width + x0 + x) * 4 + 3]) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  const side = Math.max(right - left, bottom - top) + 1;
  const offsetX = left - Math.floor((side - (right - left + 1)) / 2);
  const offsetY = top - Math.floor((side - (bottom - top + 1)) / 2);
  const data = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const sx = offsetX + x;
      const sy = offsetY + y;
      if (sx < 0 || sy < 0 || sx >= frameSize || sy >= frameSize) continue;
      const from = (sy * image.width + x0 + sx) * 4;
      data.set(image.data.subarray(from, from + 4), (y * side + x) * 4);
    }
  }
  return { width: side, height: side, data };
}

function renderStrip(icon: IconSpec): { image: Image; png: Buffer; entry: ManifestEntry } {
  const total = PHASES.reduce((sum, phase) => sum + icon.frames[phase], 0);
  const strip = new Uint8ClampedArray(icon.size * total * icon.size * 4);
  const ranges = {} as Record<Phase, Range>;
  let frame = 0;
  for (const phase of PHASES) {
    const count = icon.frames[phase];
    ranges[phase] = { start: frame, count };
    for (let i = 0; i < count; i++, frame++) {
      const image = render(
        flatten(icon.build(phase, phaseTime(phase, i, count), frame)),
        icon.camera,
        icon.size,
      );
      assertMargin(image, `${icon.name} ${phase} #${i}`);
      quantize(image);
      for (let y = 0; y < icon.size; y++) {
        const row = image.data.subarray(y * icon.size * 4, (y + 1) * icon.size * 4);
        strip.set(row, (y * icon.size * total + frame * icon.size) * 4);
      }
    }
  }
  const image = { width: icon.size * total, height: icon.size, data: strip };
  return {
    image,
    png: encodePng(image),
    entry: { size: icon.size, fps: icon.fps, frames: total, ...ranges },
  };
}

function main(): void {
  const check = process.argv.includes('--check');
  const files = new Map<string, Buffer>();
  const manifest: Record<string, ManifestEntry> = {};
  for (const icon of ICONS) {
    const { image, png, entry } = renderStrip(icon);
    files.set(`${icon.name}.png`, png);
    manifest[icon.name] = entry;
    // favicon は普段の絵（idle の 1 コマ目）
    files.set(
      `favicons/${icon.name}.png`,
      encodePng(cropSquare(image, entry.idle.start * icon.size, icon.size)),
    );
  }
  files.set('manifest.json', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`));

  if (check) {
    const stale = [...files].filter(([name, content]) => {
      const file = path.join(OUTPUT, name);
      return !existsSync(file) || !readFileSync(file).equals(content);
    });
    if (stale.length > 0) {
      console.error(`Icons are out of date: ${stale.map(([name]) => name).join(', ')}`);
      console.error('Run `pnpm icons` and commit the result.');
      process.exit(1);
    }
    console.log('Icons are up to date.');
    return;
  }

  mkdirSync(path.join(OUTPUT, 'favicons'), { recursive: true });
  for (const [name, content] of files) writeFileSync(path.join(OUTPUT, name), content);
  console.log(`Generated ${files.size} files in ${path.relative(process.cwd(), OUTPUT)}`);
}

main();
