/**
 * picoCAD 風の 3D アイコンを描いて、コマを横に並べた PNG と、再生用の manifest.json を書き出す。
 *
 *   node scripts/icons/generate.ts          生成する
 *   node scripts/icons/generate.ts --check  生成済みのファイルが最新か検証する
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { noiseCube } from './models/noise-cube.ts';
import { scissors } from './models/scissors.ts';
import { toolbox } from './models/toolbox.ts';
import { quantize } from './palette.ts';
import { encodePng } from './png.ts';
import { render } from './raster.ts';
import { flatten } from './scene.ts';
import type { IconSpec, Phase } from './spec.ts';

const OUTPUT = path.resolve(import.meta.dirname, '../../src/assets/icons');
const ICONS: readonly IconSpec[] = [toolbox, scissors, noiseCube];
const PHASES: readonly Phase[] = ['idle', 'intro', 'loop'];

interface Range {
  start: number;
  count: number;
}

type ManifestEntry = { size: number; fps: number; frames: number } & Record<Phase, Range>;

function phaseTime(phase: Phase, index: number, count: number): number {
  return phase === 'intro' ? (index + 1) / count : index / count;
}

function renderStrip(icon: IconSpec): { png: Buffer; entry: ManifestEntry } {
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
      quantize(image);
      for (let y = 0; y < icon.size; y++) {
        const row = image.data.subarray(y * icon.size * 4, (y + 1) * icon.size * 4);
        strip.set(row, (y * icon.size * total + frame * icon.size) * 4);
      }
    }
  }
  return {
    png: encodePng({ width: icon.size * total, height: icon.size, data: strip }),
    entry: { size: icon.size, fps: icon.fps, frames: total, ...ranges },
  };
}

function main(): void {
  const check = process.argv.includes('--check');
  const files = new Map<string, Buffer>();
  const manifest: Record<string, ManifestEntry> = {};
  for (const icon of ICONS) {
    const { png, entry } = renderStrip(icon);
    files.set(`${icon.name}.png`, png);
    manifest[icon.name] = entry;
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

  mkdirSync(OUTPUT, { recursive: true });
  for (const [name, content] of files) writeFileSync(path.join(OUTPUT, name), content);
  console.log(`Generated ${files.size} files in ${path.relative(process.cwd(), OUTPUT)}`);
}

main();
