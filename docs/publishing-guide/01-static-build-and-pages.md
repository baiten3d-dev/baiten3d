---
title: 静的ビルドと GitHub Pages 公開手順
subtitle: npx baiten3d build ひと叩きで任意の静的ホスティングへそのまま配信できる
kicker: 徹底攻略
publishedAt: "2026-11-29"
author: Baiten3D 公式ドキュメント
heroImage: images/engineers-office.avif
heroCaption: サーバーサイド実行環境を一切必要とせず、純粋な静的ファイル群として高速配信できる
summary: baiten3d build が生成するディレクトリ構造と、GitHub Actions を使って GitHub Pages や Cloudflare Pages へ自動公開する実践手順を解説する。
tags:
  - 公開
  - GitHub Pages
  - 静的ビルド
---

## 静的ビルドの出力構成

`npx baiten3d build` を実行すると、`baiten.yml` の `outDir`（既定 `dist`）へ自己完結した静的サイト一式が生成されます。Node.js サーバーやデータベースは不要なため、GitHub Pages・Cloudflare Pages・Netlify・Vercel・S3 のどれへもそのまま配置できます。

```text
dist-site/
├── index.html                  # 駅売店トップ（インラインCSS＋SSR HTML）
├── site-data.json              # 全媒体・全号の組版マニフェスト
├── search-index.json           # クライアント横断検索インデックス
├── sitemap.xml                 # 全記事・全アーカイブのサイトマップ
├── assets/                     # バンドル済みJS・AVIF物理プレート
└── <publication-id>/
    ├── index.html              # 最新号（見出し＋抜粋＋記事リンク）
    ├── archive/index.html      # 全記事アーカイブ索引
    ├── editions/<id>/index.html# 号外・特集号・過去号
    └── <article-slug>/index.html # 個別記事の永久正規URL（全文＋JSON-LD）
```

## GitHub Pages 自動デプロイ設定

リポジトリの `.github/workflows/pages.yml` に以下のワークフローを置き、GitHub の **Settings → Pages → Source** で **GitHub Actions** を選ぶだけで、プッシュのたびに最新号が自動公開されます。

```yaml
name: Deploy GitHub Pages
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
      - run: npm ci
      - run: npx baiten3d build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist-site
  deploy:
    needs: build
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/deploy-pages@v4
```
