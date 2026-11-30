# AGENTS.md

ウェブで使える便利ツールを集めた個人用ウェブアプリ。Vue 3 + Vite + TypeScript、pnpm。

## 方針

- フロントエンドだけで完結させる。処理はすべてブラウザ内で行い、サーバーや外部 API を前提にしない
- 公開先は Cloudflare Workers（`wrangler.jsonc` で `dist/` を静的アセットとして配信）。ルーティングは history 方式（`/tools/<id>`）。直接開かれたパスには `not_found_handling` で `index.html` を返す
- トップページは遊びの見た目（インターネット初期のウェブサイト風。青い漆喰の背景、Times の italic の見出し、明朝体のツール名、picoCAD 風のローポリ 3D アイコン）
- ツールのページは実用重視で、Tailwind CSS と `src/styles/theme.css` の色（`bg-surface`・`text-fg`・`border-border` など）で作る。ツール名の見出しだけ明朝体（`font-mincho`）にする

## 構成

- `src/tools/registry.ts`: ツールの一覧（ID・名前・アイコン・画面）。ツールを足す時はここに登録し、アイコンも用意する。画面（`component`）がないツールは準備中と表示される
- `src/tools/<id>/`: ツールごとの画面と処理。計算だけの部分は `.ts` に分けて `tests/` でテストする
- `src/styles/`: `app.css` が入口。`theme.css`（Tailwind の色）と `retro.css`（トップページ用）を読み込む。`retro.css` は `.retro` の中にだけ効かせ、ツールのページに漏らさない
- `src/components/PixelIcon.vue`: アイコンのスプライトを CSS の `steps()` で再生する
- `scripts/icons/`: アイコンを描く自作のソフトウェアレンダラーとモデル。three.js は使わない
- `wrangler.jsonc`: Cloudflare Workers の設定。Worker のコードは持たず、`pnpm run deploy` でビルドしてアセットだけを上げる
- `src/assets/icons/`: `pnpm icons` が書き出す生成物（PNG と `manifest.json`、アイコンごとの favicon `favicons/<name>.png`）

## 作業の規則

- `src/assets/icons/` と `THIRD_PARTY_NOTICES.txt` は生成物なので手で編集しない。モデルや依存を変えたら `pnpm icons` / `pnpm notices` を実行し、生成物も同じコミットに入れる
- アイコンを作る・直す時は `.claude/skills/tool-icon/SKILL.md` の手順に従う
- コミットの前に `pnpm check`（lint・型・テスト・knip・アイコンと notices が最新か）を通す。pre-commit hook を `--no-verify` で飛ばさない
- Tailwind の色名 `base` は文字サイズの `text-base` とぶつかる。文字色に使う時は `text-(--color-base)` と書き、文字サイズは `text-[1rem]` などで指定する
- 依存を足す時は、`dependencies` に入るものの推移的依存も THIRD_PARTY_NOTICES.txt に載る。devDependencies でも配布物にコードが入るもの（tailwindcss）は `scripts/generate-notices.ts` の `BUNDLED_DEV_DEPENDENCIES` に足す。ビルドツールなどを実行時の依存に引き込むパッケージは避ける（vue-router 5 を 4 にしたのはこのため）
- コミットは Conventional Commits（scope なし、subject は日本語）
