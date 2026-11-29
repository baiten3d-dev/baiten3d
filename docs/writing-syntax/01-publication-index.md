---
title: 媒体定義 index.md 全リファレンス
subtitle: ジャンル固有のハードコードを持たず、少数の直交パラメータであらゆる媒体を表現する
kicker: PUBLICATION INDEX
publishedAt: "2026-11-29"
author: Baiten3D 公式ドキュメント
heroImage: images/studio-table.webp
heroCaption: 色・紙質・書字方向・綴じ方・題字装飾を直交トークンとして宣言するだけで自由な媒体を組める
summary: 各媒体フォルダの index.md フロントマターで指定できる全パラメータ（format・writingMode・readingDirection・displayOnRack・scene等）を一覧で解説する。
tags:
  - index.md
  - トークン
  - フロントマター
---

## 統一トークン設計の原則

Baiten3D には「スポーツ紙専用」「経済紙専用」といったジャンル別のハードコード分岐はありません。すべての新聞・雑誌・週刊誌・コミックは、各フォルダ直下の `index.md` に書く**直交パラメータの組み合わせ**だけで表現されます。

| キー | 値 | 既定値 | 役割 |
| --- | --- | --- | --- |
| `title` | 文字列 | フォルダ名 | 媒体名（題字・売店・SEOタイトル） |
| `category` | 文字列 | フォルダ名 | 売店アルミ銘板のラベルおよび陳列カテゴリー |
| `format` | `newspaper` / `magazine` | `newspaper` | 新聞モードか雑誌・週刊誌モードか |
| `writingMode` | `vertical-rl` / `horizontal-tb` | 新聞: 縦 / 雑誌: 横 | 本文の書字方向 |
| `readingDirection` | `rtl` / `ltr` | 縦書き: 右開き / 横書き: 左開き | ページの開き方向（右開き・左開き） |
| `scene` | `morning-table` / `cafe-table` / `night-desk` | `morning-table` | 机上背景シーン |
| `accentColor` | CSS 色コード | テーマ既定 | 見出し帯・目次番号・記事リーダー帯の差し色 |
| `paperTint` | CSS 色コード | 紙質既定 | 紙面の地色（古紙・暖色・白コート紙等） |
| `paperFinish` | `matte` / `glossy` / `uncoated` | `matte` | 雑誌表紙の光沢・紙質表現 |
| `binding` | `perfect` / `saddle` | `perfect` | 無線綴じ（背あり）か中綴じ（ホチキス）か |
| `photoTreatment` | `monochrome` / `color` / `warm` | テーマ既定 | 紙面写真のモノクロ／カラー／暖色処理 |
| `displayOnRack` | `true` / `false` | `true` | 売店ラックへ陳列するか（`false` でも一覧・バックナンバーへ常時収録） |
| `order` | 数値 | `999` | ラック上の並び順（小さいほど左） |

## 最小記述例（横書き月刊誌）

```yaml
---
title: MONTHLY TECH
category: 技術・デザイン
format: magazine
writingMode: horizontal-tb
readingDirection: ltr
binding: perfect
paperFinish: matte
accentColor: "#1d4ed8"
paperTint: "#faf9f6"
displayOnRack: true
cover:
  image: images/cover.webp
---
```
