/**
 * THIRD_PARTY_NOTICES.txt を生成する。
 *
 *   node scripts/generate-notices.ts          生成する
 *   node scripts/generate-notices.ts --check  内容が最新か検証する (CI / pre-commit 用)
 *   node scripts/generate-notices.ts --audit  dev 依存を含む全依存のライセンス一覧を表示する
 *
 * 配布物に関わる npm 依存は、package.json の dependencies とその推移的依存に限られる。
 * devDependencies は配布されない。
 * Web アプリ: 依存をバンドルして配布する。実際にはバンドルされない推移的依存が含まれる場合があるが、
 * 表記漏れを避けるため区別しない。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { LICENSE_TEXT_FALLBACKS } from './license-fallbacks.ts';
import {
  collectPackageNotices,
  type LicenseReport,
  NOTICES_FILE,
  type NoticeEntry,
  renderLicenseAudit,
  renderNotices,
} from './notices.ts';

// npm 依存以外で取り込んだ素材がある時だけ vendored-notices.ts を作って読み込む。
// import { readVendoredNotices } from './vendored-notices.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

function readProjectName(): string {
  const manifest = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
    name?: string;
  };
  return manifest.name ?? path.basename(ROOT);
}

function readLicenseReport(scope: 'production' | 'all'): LicenseReport {
  const args = ['licenses', 'list', '--json', ...(scope === 'production' ? ['--prod'] : [])];
  const output = execFileSync('pnpm', args, { cwd: ROOT, encoding: 'utf8' }).trim();
  // 対象の依存が 0 件のとき、pnpm は JSON ではなく案内文を出力する。
  return output.startsWith('{') ? (JSON.parse(output) as LicenseReport) : {};
}

/**
 * devDependencies のうち、コードの一部が配布物に入るもの。
 * tailwindcss は、ビルドした CSS に preflight（リセット CSS）などを出力する。
 */
const BUNDLED_DEV_DEPENDENCIES = new Set(['tailwindcss']);

function pickPackages(report: LicenseReport, names: ReadonlySet<string>): LicenseReport {
  const picked: LicenseReport = {};
  for (const [license, packages] of Object.entries(report)) {
    const matches = packages.filter((pkg) => names.has(pkg.name));
    if (matches.length > 0) picked[license] = matches;
  }
  return picked;
}

function generate(): string {
  const entries: NoticeEntry[] = [
    ...collectPackageNotices(readLicenseReport('production'), LICENSE_TEXT_FALLBACKS),
    ...collectPackageNotices(pickPackages(readLicenseReport('all'), BUNDLED_DEV_DEPENDENCIES)),
    // ...readVendoredNotices(ROOT),
  ];
  return renderNotices(readProjectName(), entries);
}

const mode = process.argv.find((arg) => arg === '--check' || arg === '--audit');
const noticesPath = path.join(ROOT, NOTICES_FILE);

if (mode === '--audit') {
  console.log(renderLicenseAudit(readLicenseReport('production'), readLicenseReport('all')));
} else if (mode === '--check') {
  const current = existsSync(noticesPath) ? readFileSync(noticesPath, 'utf8') : '';
  if (current !== generate()) {
    console.error(`${NOTICES_FILE} is out of date. Run \`pnpm notices\` and stage the result.`);
    process.exit(1);
  }
} else {
  writeFileSync(noticesPath, generate(), 'utf8');
  console.log(`Generated ${NOTICES_FILE}`);
}
