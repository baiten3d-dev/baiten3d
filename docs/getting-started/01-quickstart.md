---
title: 最短5分で始める Baiten3D
subtitle: Markdownフォルダをそのまま駅の売店・3D新聞・雑誌サイトへ変換する
kicker: GETTING STARTED
publishedAt: "2026-11-29"
author: Baiten3D 公式ドキュメント
heroImage: images/studio-table.avif
heroCaption: Markdown と画像フォルダだけで、売店ラック・見開き・静的SEOサイトを一括生成できる
summary: Node.js 22以上で npx baiten3d serve を実行するだけで、Markdownディレクトリから駅の売店・12段組み新聞・雑誌/週刊誌のライブプレビューを立ち上げられる。
tags:
  - 入門
  - クイックスタート
  - CLI
---

## 動作環境とインストール

Baiten3D は保守対象の **Node.js 22 / 24** 上で動作します。プロジェクトに CLI と React コンポーネントを固定する場合は開発依存へ追加します。

```sh
npm install --save-dev baiten3d
```

グローバル導入しない場合でも `npx baiten3d serve` と `npx baiten3d build` でそのまま実行できます。

## 最小ディレクトリ構成

プロジェクト直下に `baiten.yml` と記事ディレクトリ（既定は `articles/`、本サイトのように `docs/` にも変更可能）を置き、**媒体ごとに 1 フォルダ** を作ります。

```text
my-newsstand/
├── baiten.yml
└── articles/
    ├── my-news/              # 新聞（縦書き・12段組み）
    │   ├── index.md          # 媒体設定（format: newspaper）
    │   ├── 01-release.md     # 記事 Markdown
    │   └── images/
    │       └── hero.avif
    └── my-magazine/          # 雑誌・週刊誌（横書き/縦書き・表紙1枚絵）
        ├── index.md          # 媒体設定（format: magazine）
        ├── 01-feature.md
        └── images/
            └── cover.avif
```

各媒体フォルダ直下の `index.md` にフロントマターで媒体の形式（`newspaper` / `magazine`）や配色・開き方向を宣言するだけで、駅売店の「新聞ラック」と「雑誌・週刊誌ラック」へ自動的に振り分けられます。

| コマンド | 役割 | 主なオプション |
| --- | --- | --- |
| `npx baiten3d serve` | ライブリロード付きローカル確認サーバーを起動 | `--project-dir`, `--articles-dir`, `--port` |
| `npx baiten3d build` | 静的HTML・JSON-LD・sitemap・検索JSONを一括生成 | `--project-dir`, `--out-dir`, `--site-url` |

## ローカルプレビューを起動する

```sh
npx baiten3d serve --port 4173
```

ブラウザで `http://127.0.0.1:4173/` を開くと駅売店が表示されます。Markdown や `baiten.yml` を保存すると自動で再ビルドされ、ブラウザが即座に更新されます。媒体が 1 つだけの場合は売店をスキップして直接その新聞・雑誌を開き、2 つ以上になると自動で駅売店が入口になります。
