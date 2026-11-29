---
title: 記事 Markdown 記法・図表・記事リーダー
subtitle: コードブロック・テーブル・Mermaid図の書き方と全文リーダーの自動切替
kicker: MARKDOWN SYNTAX
publishedAt: "2026-11-29"
author: Baiten3D 公式ドキュメント
summary: 記事Markdownのフロントマター項目、コード・表・Mermaid図の扱い、クリック拡大ライトボックス、新聞切り抜きと雑誌記事リーダーの自動分離仕様をまとめる。
tags:
  - Markdown
  - Mermaid
  - 記事リーダー
---

## 記事フロントマター一覧

| キー | 必須 | 説明 |
| --- | --- | --- |
| `title` | 必須 | 記事タイトル（未指定時は先頭 H1 またはファイル名） |
| `subtitle` | 任意 | サブ見出し・リード文 |
| `kicker` | 任意 | 肩見出しバッジ（例: `QUICK START`, `特集`） |
| `publishedAt` | 推奨 | 公開日（`YYYY-MM-DD`）。号編成・新着順・JSON-LD に使用 |
| `author` | 任意 | 執筆者・編集班 |
| `summary` | 推奨 | 記事要約（一覧・メタ description・抜粋に使用） |
| `heroImage` / `heroCaption` | 任意 | 記事のメイン写真（媒体フォルダからの相対パス）とキャプション |
| `tags` | 任意 | 検索対象キーワード配列 |
| `paginateBy` | 任意 | `h2` を指定すると H2 見出し単位で自動改ページ |
| `pages` | 任意 | 1 ページ 1 画像展開用の画像配列 |

## テーブル・コード・Mermaid 図

標準の GitHub Flavored Markdown のテーブル・フェンスコードブロック・`mermaid` ブロックに対応しています。紙面上で図表や写真をクリックするとライトボックスで拡大表示され、狭い紙面でも細部まで鮮明に確認できます。

```mermaid
flowchart LR
  MD[Markdown + index.md] --> CLI[npx baiten3d build]
  CLI --> HTML[静的HTML + JSON-LD + sitemap]
  CLI --> JSON[site-data.json + search-index.json]
  HTML --> VIEW[3D売店 / 新聞 / 雑誌ビューア]
```

## 「新聞切り抜き」と「雑誌記事リーダー」の自動分離

各記事の「全文リーダー」ボタンを押した際のモーダルは、媒体の `format` に合わせて世界観が自動切替されます。

- **新聞（`format: newspaper`）**：ギザギザ紙端と古紙テクスチャの「新聞切り抜き」モーダルで開きます。
- **雑誌・週刊誌（`format: magazine`）**：各誌の紙面トーン・アクセントカラー・書字方向（縦書き誌は右端起点＋縦ホイール変換）に合わせたクリーンな「記事リーダー」モーダルで開きます。
