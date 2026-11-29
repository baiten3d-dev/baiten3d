---
title: 新聞12段組みと題字・見出し表現
subtitle: 6列×12段グリッド・予約済み題字エリア・網掛け二重罫・写真重ね帯をYAMLで宣言する
kicker: NEWSPAPER LAYOUT
publishedAt: "2026-11-29"
author: Baiten3D 公式ドキュメント
summary: broadsheet-12dan テンプレートによる日本の全国紙・スポーツ紙・経済紙風の組版ルール、masthead 装飾、網掛け二重罫、photo-overlay 写真重ね見出しの指定方法を解説する。
tags:
  - 新聞組版
  - 12段組み
  - masthead
---

見出しの強弱・微細網掛け囲み・段罫の設計により、Markdown 原稿をそのまま印刷新聞のような端正な紙面へ組み上げます。

## 題字（masthead）のカスタマイズ

新聞一面右上の題字ボックスは `masthead:` オブジェクトで自由にデザインできます。

- **枠デザイン（`variant`）**：`classic-frame`（伝統枠）・`solid-banner`（全面ベタ帯）・`minimal-rule`（細罫）の 3 系統を選択できます。
- **地紋パターン（`pattern`）**：`diagonal`（斜線）・`dots`（水玉）・`lattice`（格子）・`none` から紙面の格調に合わせて選べます。
- **書体と配色（`font` / `backgroundColor`）**：`serif`（明朝）と `sans`（ゴシック）および任意の色コードを宣言するだけで全媒体を統一制御できます。

> 良い組版は、読者の視線を自然に導き、言葉の輪郭を静かに際立たせます。ジャンル専用の例外コードは一切持たず、直交トークンだけであらゆる紙面を表現します。

```yaml
masthead:
  variant: classic-frame   # classic-frame | solid-banner | minimal-rule
  pattern: diagonal        # none | diagonal | dots | lattice
  font: serif              # serif | sans
  showPageLabel: true      # 「一面」ラベルの表示
  backgroundColor: "#c71a22"
  textColor: "#ffffff"
```

## 12段組みグリッド（broadsheet-12dan）と囲み装飾

一面（`page: 1`）で `template: broadsheet-12dan` を指定すると、**6 列 × 12 段の緻密なグリッド**が組まれます。右上 6 セル（`col: 1, row: 1, colSpan: 1, rowSpan: 6`）は題字と「きょうの紙面」索引のために自動予約され、記事ブロックが重複指定されても自動で空きセルへ安全にパッキングされます。

### 囲み記事（boxStyle）の使い分け

- **`framed`**：標準の単線囲み。解説記事や定点データ表に適しています。
- **`double-frame`**：太外枠＋細内枠の二重罫タタミ囲み。巻頭コラムや用語辞典を格調高く縁取ります。
- **`tinted`**：実物の新聞さながらの **微細ドット網掛け（ハーフトーン）＋二重罫＋墨ベタ白抜き見出し** で重要特集を際立たせます。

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
        boxStyle: none         # none | framed | double-frame | tinted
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
