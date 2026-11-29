---
title: 新聞12段組みと題字・見出し表現
subtitle: 6列×12段グリッド・予約済み題字エリア・写真重ね帯をYAMLで宣言する
kicker: NEWSPAPER LAYOUT
publishedAt: "2026-11-29"
author: Baiten3D 公式ドキュメント
summary: broadsheet-12dan テンプレートによる日本の全国紙・スポーツ紙・経済紙風の組版ルール、masthead 装飾、photo-overlay 写真重ね見出しの指定方法を解説する。
tags:
  - 新聞組版
  - 12段組み
  - masthead
---

## 題字（masthead）のカスタマイズ

新聞一面右上の題字ボックスは `masthead:` オブジェクトで自由にデザインできます。

```yaml
masthead:
  variant: classic-frame   # classic-frame | solid-banner | minimal-rule
  pattern: diagonal        # none | diagonal | dots | lattice
  font: serif              # serif | sans
  showPageLabel: true      # 「一面」ラベルの表示
  backgroundColor: "#c71a22"
  textColor: "#ffffff"
```

## 12段組みグリッド（broadsheet-12dan）と自動衝突回避

一面（`page: 1`）で `template: broadsheet-12dan` を指定すると、6 列 × 12 段の緻密なグリッドが組まれます。右上 6 セル（`col: 1, row: 1, colSpan: 1, rowSpan: 6`）は題字と「きょうの紙面」索引のために自動予約され、記事ブロックが重複指定されても自動で空きセルへ安全にパッキングされます。

```yaml
sheets:
  - page: 1
    template: broadsheet-12dan
    columns: 6
    rows: 12
    blocks:
      - file: 01-lead.md
        role: lead
        col: 2
        row: 1
        colSpan: 3
        rowSpan: 6
        imageSpan: 2
        headlineStyle: solid
        tiers: 2
```

## 写真重ね縦書き帯（photo-overlay）

スポーツ紙や特集一面のように、写真の上へ豪快な縦書き袋文字帯を重ねる表現も記事側の `layout:` だけで指定できます。

```yaml
layout:
  role: lead
  colSpan: 5
  rowSpan: 5
  headlineStyle: photo-overlay
  overlayPosition: right      # right | left | top-ribbon
  overlayTone: accent         # accent | highlight | ink | paper
  overlayBadge: 速報スペシャル
```
