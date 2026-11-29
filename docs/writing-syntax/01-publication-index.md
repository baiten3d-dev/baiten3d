---
title: 媒体定義 index.md 全リファレンス
subtitle: 最小構成と、新聞・雑誌それぞれの全項目コメント付きフル設定を収録
kicker: PUBLICATION INDEX
publishedAt: "2026-11-29"
author: Baiten3D 公式ドキュメント
heroImage: images/studio-table.avif
heroCaption: 色・紙質・書字方向・綴じ方・題字装飾を直交トークンとして宣言するだけで自由な媒体を組める
summary: 各媒体フォルダの index.md の最小構成、全トークン一覧表、新聞用・雑誌用の全項目コメント付きフル設定例を掲載する。
tags:
  - index.md
  - トークン
  - フル設定例
---

## 統一トークン設計と最小構成

Baiten3D にはジャンル専用のハードコード分岐がありません。新聞も雑誌も週刊誌も漫画も、各フォルダ直下の `index.md` に宣言する直交パラメータの組み合わせだけで表現します。

最小構成は次の 4 行だけで成立します。

```yaml
---
title: MONTHLY TECH
category: 技術・デザイン
format: magazine
cover:
  image: images/cover.avif   # 画像は圧縮効率に優れる AVIF を既定推奨
---
```

## 新聞（format: newspaper）全項目コメント付きフル設定例

```yaml
---
title: バイテン開発新報               # 媒体名（題字・売店・SEOタイトル）
category: リリース・技術             # 売店アルミ銘板のラベルおよびカテゴリー名
format: newspaper                    # newspaper（新聞）または magazine（雑誌・週刊誌）
theme: classic                       # 基準スタイル: classic | bold | ledger | editorial
scene: morning-table                 # 机上背景: morning-table | cafe-table | night-desk
order: 1                             # ラック上の並び順（小さいほど左）
displayOnRack: true                  # true で売店陳列 / false で一覧・バックナンバー専用
description: 12段組み縦書き紙面で届ける技術専門紙

# 紙面・活字の直交ビジュアルトークン
accentColor: "#2c4663"               # 見出し帯・罫線・アクセントの差し色
paperTint: "#ece7dc"                 # 新聞紙の地色（古紙・暖色などを自由に調整）
photoTreatment: monochrome           # 写真調色: monochrome | color | warm
headlineFont: serif                  # 見出し書体: serif（明朝）| sans（ゴシック）
kioskPreview: broadsheet             # 売店折り畳みプレビュー型: broadsheet | impact | ledger

# 一面右上の題字（マストヘッド）装飾
masthead:
  variant: classic-frame             # classic-frame | solid-banner | minimal-rule
  pattern: diagonal                  # 地紋: none | diagonal | dots | lattice
  font: serif                        # 題字書体: serif | sans
  showPageLabel: true                # 「一面」ラベルを表示するか
  backgroundColor: "#2c4663"         # 任意の題字背景色（省略時は accentColor）
  textColor: "#ffffff"               # 任意の題字文字色
  borderColor: "#1b1a18"             # 任意の枠線色

# 自動号編成（通常号の自動押し出し設定）
startingIssueNumber: 142             # 最新号の起点号数
articlesPerEdition: 19               # 1号あたりに収める記事数（超過分は自動で過去号へ）

# 明示的な紙面割付（省略時は自動組版）
sheets:
  - page: 1
    template: broadsheet-12dan       # 6列×12段グリッド（右上6セルは題字用に自動予約）
    columns: 6
    rows: 12
    blocks:
      - file: 01-release.md          # 配置する記事ファイル名
        role: lead                   # lead | feature | standard | column-box
        col: 2                       # 開始列（1〜6、右から左）
        row: 1                       # 開始段（1〜12、上から下）
        colSpan: 3                   # 横方向の占有列数
        rowSpan: 6                   # 縦方向の占有段数
        imageSpan: 2                 # 写真サイズ重み（0〜3）
        headlineStyle: solid         # plain | solid | ruled | photo-overlay | horizontal-banner
        tiers: 2                     # 本文の段数（1〜4）
---
```

## 雑誌・週刊誌（format: magazine）全項目コメント付きフル設定例

```yaml
---
title: 週刊バイテン                   # 誌名
category: 公開・運用                 # ラック銘板ラベル兼カテゴリー名
format: magazine                     # 雑誌・週刊誌・漫画モード
theme: editorial                     # classic | bold | ledger | editorial
scene: night-desk                    # morning-table | cafe-table | night-desk
writingMode: vertical-rl             # horizontal-tb（横書き）| vertical-rl（縦書き）
readingDirection: rtl                # ltr（左開き）| rtl（右開き）
paperFinish: uncoated                # 表紙の紙質光沢: matte | glossy | uncoated
binding: saddle                      # 綴じ方: perfect（無線綴じ）| saddle（中綴じホチキス）
displayOnRack: true                  # false にするとラックから下げ、バックナンバー・一覧に残す
order: 7                             # ラック上の並び順
accentColor: "#c71a22"               # 見出し帯・目次番号・記事リーダー帯の差し色
paperTint: "#f7f3e8"                 # 紙面背景色
headlineFont: serif                  # serif | sans
photoTreatment: color                # color | monochrome | warm
description: 公開と運用を徹底解説する縦書き週刊誌

# 表紙設定（1枚絵 AVIF を推奨）
cover:
  image: images/cover.avif           # 推奨 3:4 比率の AVIF 画像（896×1200等）
  overlay: false                     # false: 1枚絵をそのまま表示 / true: HTML帯を重ねる
  logoStyle: vertical-stamp          # overlay: true 時のロゴ型: bold-banner | editorial-serif | vertical-stamp
  badge: 公開・運用特大号             # 任意の号バッジ
  tagline: GitHub Pages公開＆SEO設計 # 任意のキャッチコピー
  sublines:                          # overlay: true 時の副見出しリスト
    - サブパス配置と親サイト往復
    - displayOnRack陳列制御

# ページ構成（省略時は全記事を順番に自動配置）
sheets:
  - page: 1
    template: magazine-toc           # 自動生成目次（クリックで3Dめくり移動）
    sectionLabel: 目次
    blocks: []
  - page: 2
    template: magazine-feature       # 巻頭特集テンプレート
    sectionLabel: 徹底攻略
    blocks:
      - file: 01-static-build.md
        boxStyle: none               # none | framed | double-frame | tinted
---
```

## 主要トークン一覧

| キー | 値 | 既定値 | 役割 |
| --- | --- | --- | --- |
| `format` | `newspaper` / `magazine` | `newspaper` | 新聞か雑誌・週刊誌か |
| `writingMode` | `vertical-rl` / `horizontal-tb` | 新聞: 縦 / 雑誌: 横 | 書字方向 |
| `readingDirection` | `rtl` / `ltr` | 縦書き: 右 / 横書き: 左 | 開き方向 |
| `binding` | `perfect` / `saddle` | `perfect` | 無線綴じ / 中綴じ |
| `displayOnRack` | `true` / `false` | `true` | ラック陳列 ON/OFF |
