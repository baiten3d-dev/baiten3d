---
title: 表紙1枚絵と 1ページ1画像（漫画・写真集）
subtitle: 画像は AVIF を既定推奨。表紙アートや漫画原稿をそのまま物理本として陳列する
kicker: COVER & FULL-BLEED
publishedAt: "2026-11-29"
author: Baiten3D 公式ドキュメント
summary: 2026年標準の AVIF 画像運用方針、cover.image による 1 枚絵表紙の貼り込みルール、pages[] による 1 ページ 1 画像自動展開のフル記述例を解説する。
tags:
  - AVIF
  - 表紙1枚絵
  - full-bleed-image
---

## 画像フォーマットの基本方針（AVIF 既定）

Baiten3D では、表紙アート・記事写真・漫画原稿・背景プレートのすべてで **AVIF（`.avif`）を既定フォーマットとして推奨**します。同じ画質であれば WebP と比べてファイルサイズを 20〜80% 削減でき、透過アルファ（RGBA）も含めて現代の主要ブラウザすべてでネイティブ描画できます。WebP は AVIF が使えない特殊な制約がある場面に限定してください。

## 表紙 1 枚絵の設定（`cover.image`）

画像生成ツールやデザインソフトで仕上げた 3:4 比率の AVIF 表紙を 1 枚置くだけで、Blender Cycles でレンダリングした物理カバープレート（小口の紙束積層・背の立体感・卓上接地影）へ精密に貼り込まれます。

```yaml
cover:
  image: images/cover.avif   # 推奨アスペクト比 3:4（例: 896×1200 AVIF）
  overlay: false             # 既定 false（1枚絵をそのまま見せる。true で HTML 帯を重ねる）
  badge: 2026年12月号         # 任意の号バッジ（overlay: true 時やフォールバック時に使用）
  tagline: 特集 立体Web出版   # 任意のキャッチコピー
```

## 1 ページ 1 画像（漫画・写真集・グラビア）の書き方

漫画や写真集のように 1 ページを丸ごと 1 枚の画像で構成したい場合は、記事 Markdown のフロントマターに `pages:` 配列を書くだけで、全ページが `full-bleed-image` シートへ自動展開されます。

```yaml
---
title: 第1話 朝の駅ホーム              # 話タイトル（目次・検索・URL見出しに使用）
kicker: COMIC                          # 任意のラベル
publishedAt: "2026-11-29"              # 公開日
summary: 朝のホームから始まる物語      # 検索・OGP 用の要約
pages:
  - src: images/ep01-p01.avif          # 1ページ目画像（媒体フォルダからの相対パス）
    alt: 1ページ目：朝のホーム         # スクリーンリーダー・SEO 用の代替テキスト
  - src: images/ep01-p02.avif
    alt: 2ページ目：売店ラックの前で
  - src: images/ep01-p03.avif
    alt: 3ページ目：ページをめくる
    caption: 任意で画面下部にキャプションを重ねられる
  - src: images/ep01-p04.avif
    alt: 4ページ目：見開きラストカット
---
```

右開き漫画にする場合は `index.md` 側で `readingDirection: rtl`・`binding: saddle`（中綴じ）を指定するだけで、1P→2P が右から左へ自然に流れ、ノドの陰影と 3D ページめくりも 1:1 解像度のまま美しく描画されます。
