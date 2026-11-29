---
title: displayOnRack 陳列制御とバックナンバー運用
subtitle: 連載をずらりと並べるも良し、過去巻をバックナンバーへ収めるも良し
kicker: 陳列と号運用
publishedAt: "2026-11-29"
author: Baiten3D 公式ドキュメント
summary: "雑誌・週刊誌・漫画で同一カテゴリーの複数冊を自由に陳列しつつ、displayOnRack: false で棚から下げてバックナンバーへ収めるルールとフル設定例を解説する。"
tags:
  - displayOnRack
  - バックナンバー
  - 号外
---

## 雑誌・漫画の柔軟なラック陳列ルール

新聞は「1 媒体につき最新 1 紙を陳列し、過去号はバックナンバーへ」という運用が基本ですが、雑誌や漫画連載では同じカテゴリーでも第 1 巻・第 2 巻・第 3 巻と複数巻をラックへずらりと並べたい場面があります。Baiten3D では `displayOnRack` 1 行だけで両方の運用へ柔軟に対応できます。

- **既定値（`displayOnRack: true`）**：同じ `category` を持つ複数フォルダを作ってもすべてラックに並びます。5 冊以上になると自動で 4 冊ごとの複数段金属ラックへ展開されます。
- **ラックから下げる（`displayOnRack: false`）**：売店ラックから下げつつ、「一覧」タブ・検索・バックナンバー・個別記事 URL からは常に閲覧できます。
- **カテゴリー最新 1 冊保証**：同一カテゴリーに属する全冊を `displayOnRack: false` にした場合でも、公開日が最新の 1 冊だけは自動でラックへ陳列されます。

> カテゴリー最新 1 冊保証をドメイン層に組み込んでいるため、設定ミスによる「売店の棚が空になる事故」を構造的に防ぎます。

## 号外・特集号・自動押し出しの運用設計

通常号では `articlesPerEdition` を超えた古い記事から自動的に過去号（第 N-1 号）へ押し出されます。一方、突発的なリリース発表は `kind: extra`（号外）、深掘り企画は `kind: special`（特集号）として `editions[]` へ明示定義できます。

さらに `editions[]` 側の各号にも `displayOnRack: true` を個別に指定できるため、「普段の過去号はバックナンバーへ収めつつ、反響の大きい特別号や連載 1 巻だけは売店ラックの前面へ並べておく」といった実店舗さながらの棚づくりがコードレスで完結します。

```yaml
---
title: バイテン開発新報
category: リリース・技術
format: newspaper
displayOnRack: true                  # 媒体自体のラック陳列 ON/OFF（既定 true）
startingIssueNumber: 142             # 通常号の起点号数
articlesPerEdition: 19               # 超過した古い記事から自動的に過去号へ押し出し

# 任意の号外・特集号・過去巻の明示定義
editions:
  - id: extra-v1-launch              # URL（/<pub>/editions/extra-v1-launch/）に使われるID
    kind: extra                      # regular（通常号）| special（特集号）| extra（号外）
    title: 正式リリース号外           # バックナンバー棚・見出しに表示される号タイトル
    publishedAt: "2026-11-29"        # 発行日
    displayOnRack: false             # true にすると過去号や別巻も個別に売店ラックへ陳列できる
    articles:                        # この号へ収録する記事ファイル名一覧
      - extra-v1-launch.md
  - id: special-seo-architecture
    kind: special
    title: SEOと静的配信 特集号
    publishedAt: "2026-11-28"
    displayOnRack: false
    articles:
      - special-seo-architecture.md
---
```
