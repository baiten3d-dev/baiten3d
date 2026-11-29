---
title: 記事 Markdown 記法・図表・記事リーダー
subtitle: 記事フロントマターの最小構成から全項目コメント付きフル設定・図表/Mermaid記法まで
kicker: MARKDOWN SYNTAX
publishedAt: "2026-11-29"
author: Baiten3D 公式ドキュメント
summary: 記事Markdownフロントマターの最小構成と全項目コメント付きフル設定、表・コード・Mermaid図の扱い、新聞切り抜きと雑誌記事リーダーの自動分離をまとめる。
tags:
  - Markdown
  - Mermaid
  - フル設定例
---

## 記事フロントマターの最小構成

最小限これだけで記事として認識され、要約や見出しは本文から自動抽出されます。

```yaml
---
title: 初めての記事
publishedAt: "2026-11-29"
---
```

## 記事フロントマター全項目コメント付きフル設定例

```yaml
---
title: 立体Web組版の実践               # 記事タイトル（必須。未指定時は先頭H1またはファイル名）
subtitle: 紙の身体性と静的SEOの両立    # 任意のサブ見出し・リード文
kicker: 特集・設計                     # 任意の肩見出しバッジ
author: 編集部                         # 執筆者・編集班名
publishedAt: "2026-11-29"              # 公開日（YYYY-MM-DD、新着順・号編成・JSON-LDに使用）
updatedAt: "2026-11-30"                # 任意の更新日（JSON-LD dateModified に出力）
summary: 一覧・OGP・抜粋で使う記事要約 # 検索・最新号ページの抜粋テキストに使用
heroImage: images/hero.avif            # 記事メイン写真（媒体フォルダからの相対 AVIF パス）
heroCaption: 写真の下に出るキャプション # 任意の写真説明文
tags: [設計, SEO, 3D]                  # 横断検索の対象タグ配列
paginateBy: none                       # none（既定・1ページ内スクロール）| h2（H2見出しごとに自動改ページ）
editionId: extra-v1                    # 特定の号（editions[].id）へ明示的に所属させる場合
editionKind: regular                   # regular（通常号）| special（特集号）| extra（号外）
pinned: false                          # true にすると過去号押し出し対象から保護

# 新聞紙面でのブロック配置・見出し表現を記事側から直接指定する場合（任意）
layout:
  role: lead                           # lead | feature | standard | column-box
  colSpan: 5                           # 横の占有列数（1〜6）
  rowSpan: 5                           # 縦の占有段数（1〜12）
  headlineStyle: photo-overlay         # plain | solid | ruled | photo-overlay | horizontal-banner
  overlayPosition: right               # photo-overlay 時の帯位置: right | left | top-ribbon
  overlayTone: accent                  # accent | highlight | ink | paper
  overlayBadge: 速報スペシャル         # 帯の上部に載るバッジ文言
  boxStyle: none                       # none | framed | double-frame | tinted
  tiers: 2                             # 本文段数（1〜4）
---
```

## テーブル・コード・Mermaid 図と記事リーダー

標準の GFM テーブル・フェンスコードブロック・`mermaid` ブロックに対応しています。紙面上で図表や写真をクリックするとライトボックスで拡大表示され、「全文リーダー」を押すと新聞は「新聞切り抜き」、雑誌・週刊誌は各誌のトーンと書字方向に統一された「記事リーダー」で開きます。

```mermaid
flowchart LR
  MD[Markdown + index.md] --> CLI[npx baiten3d build]
  CLI --> HTML[静的HTML + JSON-LD + sitemap]
  CLI --> JSON[site-data.json + search-index.json]
  HTML --> VIEW[3D売店 / 新聞 / 雑誌ビューア]
```
