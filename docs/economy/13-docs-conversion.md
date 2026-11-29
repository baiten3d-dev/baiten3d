---
title: 構造化データと安全なナビゲーション検証の実装詳細
subtitle: NewsArticle・BreadcrumbList自動生成とXSSプロトコル防御の仕組み
kicker: 信頼設計
publishedAt: "2026-11-29"
summary: 全個別記事へのJSON-LD構造化データ出力と、親サイトリンク設定時の isSafeNavigationHref による安全なプロトコル検証仕様を詳解。
tags: [JSON-LD, セキュリティ, SEO]
---

検索エンジンや外部サイトから信頼されるメディア基盤を構築するには、構造化データの正確さと入力値の安全性検証が欠かせない。

## NewsArticle・BreadcrumbListの自動出力

Baiten3Dの静的ビルダーは、各記事の永久URLページ（`/{pub}/{slug}/`）へ自己参照 `canonical`・OGPメタタグ・`NewsArticle` JSON-LD（見出し・公開日・著者・要約・代表AVIF画像URL）および3階層 `BreadcrumbList` JSON-LDを自動出力する。手作業でJSON-LDを記述する際の構文ミスや更新漏れを完全に排除した。

## 親サイト動線のプロトコル検証（XSS防御）

さらに `baiten.yml` の `navigation.parentLink` や `headerLinks`・`footer.links` に設定されるURLは、ドメイン層の `isSafeNavigationHref()` によって `http://`・`https://`・相対パス（`/`・`./`・`../`）のみを許可し、`javascript:` や `data:` などの危険なスキームをビルド時と描画時の双方で確実に遮断する。設定ミスや外部由来データからのXSSリスクを構造的に防ぐ堅牢な防御層となっている。
