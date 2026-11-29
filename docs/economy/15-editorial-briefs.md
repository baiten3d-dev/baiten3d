---
title: 編集局短信・導入チェックリスト総覧
subtitle: 最小4行から本番運用・GitHub Pages自動公開までの重要確認事項
kicker: 導入総覧
publishedAt: "2026-11-29"
summary: Baiten3Dを新規導入・既存サイトへ組み込む際に押さえておくべき設定・画像・SEO・CI検証の重要チェック項目を凝縮。
tags: [チェックリスト, 運用, 導入]
---

Baiten3Dを本番運用へ投入する際に確認しておきたい実務ポイントを、設計・資産・配信の3軸で整理した。

## 1. 設定ファイルとディレクトリ設計

- プロジェクト直下に `baiten.yml` を置き、`siteUrl`（サブパス含む本番URL）と `articlesDir`・`outDir` を宣言する。
- 既存サイト配下へ組み込む場合は `navigation.parentLink` へ親サイトの戻り先を明記し、`headerLinks`・`footer` でGitHubや問い合わせ導線を添える。
- 各媒体フォルダ直下の `index.md` は最小4行（`title`・`category`・`format`・`cover.image`）から始め、必要に応じて `displayOnRack` や `sheets[]` を追加する。

## 2. 画像フォーマットと紙面品質

- 表紙1枚絵・記事写真・漫画原稿はすべて **AVIF（`.avif`）** を既定フォーマットとして統一し、WebPはAVIF不可の特殊環境のみに限定する。
- 新聞12段組みでは各記事の段数・枠面積に見合う十分な本文量を確保し、囲み強調には `framed`・`double-frame`・`tinted`（微細網掛け二重罫）を使い分ける。
- 雑誌・週刊誌では `##` 見出し・`-` 箇条書き・`>` 引用・コードブロック・表を標準Markdownで書くだけで印刷雑誌品質へ自動組版される。

## 3. 自動ビルドと継続品質検証

- GitHub Pagesへ公開する場合は `.github/workflows/pages.yml` を配置し、リポジトリ設定のPagesソースを「GitHub Actions」へ設定する。
- 公開前に `npx baiten3d build` でYAML構文エラーと画像リンク切れがゼロであることを確認し、`sitemap.xml` と `canonical` のURL整合を確かめてリリース完了となる。
