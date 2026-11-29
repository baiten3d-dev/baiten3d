---
title: 永久ＵＲＬと静的ＳＥＯで資産化を確立
subtitle: 号が切り替わっても記事ＵＲＬは不変、重複インデックスを構造的に根絶
kicker: SEO・アーキテクチャ
publishedAt: "2026-11-29"
heroImage: images/modern-towers.avif
heroCaption: 長期的な検索資産を積み上げる静的HTML＋正規URL基盤
summary: Baiten3Dが採用する永久不変の記事URL（/{pub}/{slug}/）、自己参照canonical、NewsArticle JSON-LD、抜粋非重複設計の経済的・検索的合理性を解説する。
tags: [SEO, canonical, JSON-LD]
---

# 永久ＵＲＬと静的ＳＥＯで資産化を確立

定期刊行物型のWebメディアが抱える最大の構造課題は、「最新号が更新されるたびに過去記事のURLや検索評価が散逸する」点にある。Baiten3Dはこの問題に対し、号番号を一切含まない永久不変の記事URL（`/{publication-id}/{article-slug}/`）を唯一の正規ページとする明快な情報設計を打ち出した。

個別記事ページには本文全文・図表・コードブロックに加えて、自己参照 `canonical`、`NewsArticle` と `BreadcrumbList` のJSON-LD構造化データ、さらにOGPメタタグを静的HTMLとして出力する。一方で最新号ページ（`/{pub}/`）や過去号ページ（`/{pub}/editions/{id}/`）、全記事アーカイブ（`/{pub}/archive/`）には見出しと冒頭要約、正規ページへのリンクのみを掲載し、検索エンジンが重複コンテンツと誤認するリスクを構造的に断ち切っている。

さらに `siteUrl` を設定するだけで全記事・全アーカイブを網羅した `sitemap.xml` が自動生成される。記事が100本、500本と積み上がっても過去の被リンク資産が毀損せず、複利のように検索流入が積み上がる設計だ。
