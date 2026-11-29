# Baiten3D

Markdown と画像フォルダから、駅の売店に並ぶ **3D 新聞・雑誌・週刊誌・コミック** を生成し、ブラウザでめくって読める React 19 ライブラリ＆ SEO 静的サイトジェネレータです。

[![npm version](https://img.shields.io/npm/v/baiten3d)](https://www.npmjs.com/package/baiten3d)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Ko-fi](https://img.shields.io/badge/Sponsor-Ko--fi-ff5e5b?logo=ko-fi&logoColor=white)](https://ko-fi.com/karrinn)

![駅の売店から新聞・雑誌を開き、記事拡大・虫眼鏡・検索絞り込みまでを行う実画面デモ](assets/demo.gif)

[公式ドキュメント兼ライブデモを見る](https://baiten3d-dev.github.io/baiten3d/)

## クイックスタート

プロジェクトディレクトリで `npx baiten3d serve` を実行し、表示された URL をブラウザで開きます。既定では直下の `articles/`（または `baiten.yml` の `articlesDir`）にある Markdown を読み込みます。

```sh
npx baiten3d serve
```

Markdown が `docs/` にある場合は `--articles-dir docs` を指定します。設定の詳細は [公式ドキュメント（`baiten.yml` 設定ガイド）](https://baiten3d-dev.github.io/baiten3d/getting-started/baiten-config/) を参照してください。

## インストール

保守対象の Node.js 22 / 24 上で動作します。プロジェクトに CLI と React コンポーネントを固定する場合は開発依存へ追加します。

```sh
npm install --save-dev baiten3d
```

グローバルにインストールする場合は `npm install -g baiten3d` を実行し、`baiten3d serve` または `baiten3d build` を使用します。

## 書いてプレビューする

`articles/my-news/index.md` と記事 Markdown を配置します。

```text
my-newsstand/
├── baiten.yml
└── articles/
    ├── my-news/              # 新聞（縦書き・12段組み）
    │   ├── index.md          # 媒体設定（format: newspaper）
    │   ├── 01-release.md     # 記事 Markdown
    │   └── images/
    └── my-magazine/          # 雑誌・週刊誌・コミック
        ├── index.md          # 媒体設定（format: magazine）
        ├── 01-feature.md
        └── images/
            └── cover.avif    # 表紙 1 枚絵（AVIF 推奨）
```

`articles/my-news/index.md` の最小例：

```markdown
---
title: バイテン開発新報
category: IT・技術
format: newspaper
theme: it-broadsheet
scene: morning-table
---
```

- **新聞（`format: newspaper`）**：縦書き 12 段組み紙面・記事クリック拡大・光学虫眼鏡・全記事からの横書き切り抜きモーダル・3D ページめくりを備えます。
- **雑誌・週刊誌・コミック（`format: magazine`）**：表紙 1 枚絵の 3D ヒンジ開閉、横書き／縦書きページ内スクロール、文字サイズ切替（小／標準／大）、`paginateBy: "h2"` 自動改ページ、`pages[]` による 1 ページ 1 画像コミック展開に対応します。
- **売店検索とラック切替**：売店トップで新聞ラック ⇔ 雑誌・週刊誌ラックを切り替えられ、検索ボックスから全媒体・全記事を即座に絞り込めます。
- **SEO 永久 URL とモバイル最適化**：記事ごとに恒久 URL（`/{pub}/{slug}/`）・`canonical`・`NewsArticle` / `BreadcrumbList` JSON-LD・`sitemap.xml` を生成します。PC では紙面／見開きへ、モバイルでは横書き全文リーダーへ直接着地します。

```sh
npx baiten3d serve
```

ファイルを保存するとプレビューが自動で更新されます。

## サイト設定と Google Tag Manager（`baiten.yml` / `headFile`）

プロジェクト直下の `baiten.yml` でサイト名・公開 URL（サブパス配置対応）・親サイト戻り動線・`<head>` 追記ファイルを指定できます。

```yaml
title: 本日の売店
description: Markdownから3D新聞・雑誌・週刊誌を生成する出版サイト
articlesDir: docs
outDir: dist-site
siteUrl: https://example.com/baiten/
headFile: head.html
```

Google Tag Manager や Search Console の所有権確認タグを全ページへ差し込むには、`baiten.yml` と同じディレクトリに `head.html` を置きます（[Grimoire3D](https://github.com/kkm-horikawa/grimoire3d) の `headFile` と同一仕様）。

```html
<!-- Google Tag Manager の head スニペットを貼り付け -->
<!-- <meta name="google-site-verification" content="your-token"> -->
```

- `npx baiten3d build` で全出力 HTML の `<head>` へ差し込まれ、`npx baiten3d serve` のローカルプレビュー時は自動でスキップされます。
- `<title>`・`canonical`・`description`・OGP など Baiten3D が管理するタグはビルド時に自動で検出・拒否されます。

## ビルドと公開

```sh
npx baiten3d build
```

生成された静的サイト一式（既定 `dist/`、`baiten.yml` の `outDir` で変更可）を GitHub Pages や Cloudflare Pages など任意の静的ホスティングへそのままデプロイできます。

## 公式ドキュメント（本リポジトリ `docs/` に収録）

本リポジトリ直下の [`baiten.yml`](baiten.yml) と `docs/` 自体が Baiten3D で組まれた公式ドキュメント兼ライブデモです。

- **新聞ラック**：`docs/it-news/`（バイテン開発新報）・`docs/sports/`（バイテン速報）・`docs/economy/`（日刊バイテン経済）・`docs/culture/`（夕刊バイテン）
- **雑誌・週刊誌ラック**：`docs/getting-started/`（BAITEN3D 入門）・`docs/writing-syntax/`（組版・書き方ハンドブック）・`docs/publishing-guide/`（週刊バイテン）・`docs/comic-guide/`（まんがでわかる Baiten3D）

---

[Contributing](CONTRIBUTING.md) · [MIT License](LICENSE) · [Sponsor on Ko-fi](https://ko-fi.com/karrinn)
