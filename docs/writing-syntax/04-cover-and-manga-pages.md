---
title: 表紙1枚絵と 1ページ1画像（漫画・写真集）
subtitle: 画像生成やイラストで作った表紙・漫画原稿をそのまま物理本として陳列する
kicker: COVER & FULL-BLEED
publishedAt: "2026-11-29"
author: Baiten3D 公式ドキュメント
summary: cover.image による 1 枚絵表紙の貼り込みルールと、記事フロントマターの pages[] 配列を使った 1 ページ 1 画像（full-bleed-image）自動見開き展開の書き方を解説する。
tags:
  - 表紙1枚絵
  - 漫画
  - full-bleed-image
---

## 表紙 1 枚絵の設定（`cover.image`）

画像生成ツールやデザインソフトで仕上げた表紙画像を 1 枚用意するだけで、Blender Cycles でレンダリングした物理カバープレート（小口の紙束積層・背の立体感・卓上接地影）へ精密に貼り込まれます。

```yaml
cover:
  image: images/cover.webp   # 推奨アスペクト比 3:4（例: 896×1200）
  overlay: false             # 既定 false（1枚絵をそのまま見せる。true で HTML 帯を重ねる）
```

表紙画像が指定されている場合、既定で余計な HTML テキストは重ねません。表紙画像を未指定にした場合のみ、`title`・`tagline`・`badge` から自動でフォールバック表紙を合成します。

## 1 ページ 1 画像（漫画・写真集・グラビア）の書き方

漫画や写真集のように「1 ページを丸ごと 1 枚の画像」で構成したい場合は、記事 Markdown のフロントマターに `pages:` 配列を書くだけで、全ページが `full-bleed-image` シートへ自動展開されます。

```yaml
---
title: 第1話 朝の駅ホーム
publishedAt: "2026-11-29"
pages:
  - src: images/ep01-p01.webp
    alt: 1ページ目：朝のホームに降り立つ主人公
  - src: images/ep01-p02.webp
    alt: 2ページ目：売店ラックから雑誌を手に取る
  - src: images/ep01-p03.webp
    alt: 3ページ目：ページをめくる
    caption: 任意で画面下部にキャプションを重ねることも可能
  - src: images/ep01-p04.webp
    alt: 4ページ目：見開きラストカット
---
```

右開き漫画にする場合は `index.md` 側で `readingDirection: rtl`・`binding: saddle`（中綴じ）を指定するだけで、1P→2P が右から左へ自然に流れ、ノドの陰影と 3D ページめくりも 1:1 解像度のまま美しく描画されます。
