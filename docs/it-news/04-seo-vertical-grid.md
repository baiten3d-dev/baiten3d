---
title: 検索エンジンと紙面の両立
subtitle: 永久不変URLとcanonical正規化の実践
kicker: SEO設計
author: 堀川 慎
publishedAt: "2026-11-26"
summary: 定期刊行の最新号が切り替わっても個別記事URLを永久不変に保ち、重複コンテンツを構造的に防ぐBaiten3DのSEO設計を解説する。
tags: [SEO, canonical, JSON-LD]
---

新聞スタイルや雑誌スタイルの定期刊行サイトで最も注意すべきなのが、号の更新に伴う記事URLの変動と重複コンテンツの発生だ。最新号の一面や見開きは日々入れ替わるため、そこに記事全文を重複出力すると検索エンジンがどのURLを正規ページとみなすべきか迷い、評価が分散してしまう。

## 個別記事URLを号から切り離す

Baiten3Dでは個別記事のURLに号数を含めず、媒体IDと記事スラッグのみで構成する永久不変URL（`/{pub}/{slug}/`）に固定した。最新号と過去号の紙面HTMLには見出しと抜粋、そして個別記事へのリンクだけを出力し、記事全文と `NewsArticle`・`BreadcrumbList` の構造化データ（JSON-LD）は個別記事ページへ一元化する。これにより号が押し出されても被リンクと検索評価が失われない。

## サブパス運用と自動サイトマップ

さらに `baiten.yml` の `siteUrl` へ `https://example.com/baiten/` のようにサブパス付きURLを宣言すれば、全HTMLの `canonical`・`og:url`・`sitemap.xml`・相対 `baiten-root` メタが自動で整合する。既存ブログやポートフォリオの一角へ売店をそのまま組み込める設計だ。
