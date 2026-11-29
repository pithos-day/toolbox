# AGENTS.md

ウェブで使える便利ツールを集めた個人用ウェブアプリ。Vue 3 + Vite + TypeScript、pnpm。

## 方針

- フロントエンドだけで完結させる。処理はすべてブラウザ内で行い、サーバーや外部 API を前提にしない
- 公開先は未定。決まるまでルーティングは hash 方式（`/#/tools/<id>`）のままにする
- 見た目はインターネット初期のウェブサイト風（青い漆喰の背景、Times の italic の見出し、明朝体のツール名、picoCAD 風のローポリ 3D アイコン）

## 構成

- `src/tools/registry.ts`: ツールの一覧（ID・名前・アイコン）。ツールを足す時はここに登録し、アイコンも用意する
- `src/components/PixelIcon.vue`: アイコンのスプライトを CSS の `steps()` で再生する
- `scripts/icons/`: アイコンを描く自作のソフトウェアレンダラーとモデル。three.js は使わない
- `src/assets/icons/`: `pnpm icons` が書き出す生成物（PNG と `manifest.json`）

## 作業の規則

- `src/assets/icons/` と `THIRD_PARTY_NOTICES.txt` は生成物なので手で編集しない。モデルや依存を変えたら `pnpm icons` / `pnpm notices` を実行し、生成物も同じコミットに入れる
- アイコンを作る・直す時は `.claude/skills/tool-icon/SKILL.md` の手順に従う
- コミットの前に `pnpm check`（lint・型・テスト・knip・アイコンと notices が最新か）を通す。pre-commit hook を `--no-verify` で飛ばさない
- 依存を足す時は、`dependencies` に入るものの推移的依存も THIRD_PARTY_NOTICES.txt に載る。ビルドツールなどを実行時の依存に引き込むパッケージは避ける（vue-router 5 を 4 にしたのはこのため）
- コミットは Conventional Commits（scope なし、subject は日本語）
