---
title: 編集短信：主要設定の最小チェックリスト
subtitle: 公開前に確認したい5つの必須ポイント
kicker: 編集短信
publishedAt: "2026-11-29"
summary: siteUrl末尾スラッシュ、AVIF変換、displayOnRack確認、navigation.parentLink設定、CIビルド確認の5点を簡潔にまとめる。
tags: [チェックリスト, 公開準備]
---

公開前チェックは次の5点だ。① `baiten.yml` の `siteUrl` にサブパスまで正しく書いたか。② 表紙・記事画像はAVIF形式になっているか。③ 棚から下げたい旧号に `displayOnRack: false` を付けたか。④ 親サイトがある場合は `navigation.parentLink` を設定したか。⑤ `npx baiten3d build` で警告や画像欠損が出ていないか。これだけで安全に本番公開できる。
