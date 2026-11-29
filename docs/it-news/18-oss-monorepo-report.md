---
title: 静的出版ツール群のオープンソース開発最前線
subtitle: CLI一本でビルド・SSEライブリロード・静的検索索引・GitHub Pages公開を完結させる設計
kicker: OSSレポート
author: 編集部
publishedAt: "2026-11-28"
summary: 記事フォルダにMarkdownとAVIF画像を置くだけで、駅売店・新聞・雑誌・検索・アーカイブを自動生成するBaiten3DのCLIとクリーンアーキテクチャ設計。
tags: [OSS, CLI, アーキテクチャ]
---

```bash
npx baiten3d build --project-dir .
npx baiten3d serve --project-dir . --port 4173
```

ドキュメントや技術記事を美しい媒体へ変換するオープンソースツールでは、設定ファイルの簡潔さと「最小構成で即座に動き、必要になったらフル設定へ伸ばせる」段階的な設計が採用の決め手となる。

## 単一コマンドで完結する執筆と公開

Baiten3Dではプロジェクト直下に `baiten.yml` と記事フォルダ（`articles/` または `docs/`）を置き、`npx baiten3d serve` を叩くだけでローカルプレビューサーバーが立ち上がる。サーバーはgzip圧縮配信に加えてファイル監視とSSE（Server-Sent Events）による自動ライブリロードを備えており、Markdownを保存した瞬間にブラウザ側の立体紙面が更新される。

本番公開時は `npx baiten3d build` 一発で、駅売店トップ・全媒体の見開き・個別記事の永久URL・号外およびバックナンバー一覧・`search-index.json`・`sitemap.xml` まで全静的ファイルが生成される。

## クリーンアーキテクチャで層境界を自動監視

システム内部では「ドメイン層（組版グリッド計算・`displayOnRack` ラック陳列・号の自動押し出し）」「アダプタ層（Markdown解析・ファイルシステム読込・静的HTML生成・React 19ビューア）」を厳格に分離した。

層間の依存方向は `dependency-boundary.test.ts` によってCI上で毎コミット自動検証されており、ドメイン層がDOM APIやNode.jsのI/Oへ誤って依存することを構造的に防いでいる。将来的に新しい媒体フォーマットや組版トークンを追加しても既存の紙面骨格を壊さず安全に拡張できる土台がここに整った。
