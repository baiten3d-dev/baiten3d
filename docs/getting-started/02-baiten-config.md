---
title: baiten.yml 設定と親サイト動線
subtitle: 最小構成から全項目コメント付きのフル設定まで、サブパス配置と親サイト往復を網羅する
kicker: CONFIGURATION
publishedAt: "2026-11-29"
author: Baiten3D 公式ドキュメント
summary: プロジェクト直下の baiten.yml の最小構成と全項目コメント付きフル設定例、サブパス配置と親サイト戻り動線（navigation）を解説する。
tags:
  - baiten.yml
  - ナビゲーション
  - サブパス
---

## 最小構成（まずはこれだけで動く）

`baiten.yml` 自体を省略しても動作しますが、公開 URL とサイト名を明示する最小構成は次の 3 行です。

```yaml
title: 本日の新聞
articlesDir: docs
siteUrl: https://example.com/baiten/
```

## 全項目コメント付きフル設定例

すべての設定キーと役割を一覧できるフル版です。不要な項目はそのまま削って構いません。

```yaml
# サイト全体の名称（HTML <title>、JSON-LD、単一ラック時の見出しに使用）
title: 本日の新聞

# サイト説明文（meta description / OGP description に出力）
description: Markdownから3D駅売店・新聞・雑誌・週刊誌を生成する出版サイト

# 媒体フォルダ（index.md と記事群）を格納するディレクトリ（既定: articles）
articlesDir: docs

# `baiten3d build` の静的サイト出力先ディレクトリ（既定: dist）
outDir: dist-site

# 公開ベース URL（サブパス配置時は必ずサブパスまで含める。末尾 `/` は自動補完）
# canonical・OGP url・sitemap.xml・JSON-LD すべてに反映される
siteUrl: https://example.com/baiten/

# Google Tag Manager やサイト所有権確認タグを全ページ <head> へ追記する HTML フラグメント（Grimoire3D 互換）
# プロジェクトディレクトリ配下の相対パスで指定（`serve` プレビュー時は自動スキップ）
headFile: head.html

# 入口ビューの指定（未指定時は 1媒体なら front-page、2媒体以上なら stand）
# stand: 駅売店から開始 / front-page: 先頭媒体を直接開く
entryView: stand

# 売店から紙面へ入るときの演出（false | true | subtle、既定: false）
entryZoomAnimation: subtle

# 親サイトや外部リンクとの行き来を定義する汎用ナビゲーション（未設定時は完全非表示）
navigation:
  # 親サイト（ブログ・3D空間・トップページ等）へ戻る動線。売店ヘッダー左端に表示
  parentLink:
    label: ホームへ戻る          # 表示ラベル（例: "別荘へ戻る" / "トップへ"）
    href: /                      # 絶対URL・ルート相対（/）・相対パス（../）が使用可能
    external: false              # true にすると target="_blank" で新規タブ表示

  # 売店ヘッダー右側に並べる補助リンク配列（1〜3件程度を推奨）
  headerLinks:
    - label: 書庫
      href: /library/
    - label: GitHub
      href: https://github.com/baiten3d-dev/baiten3d
      external: true

  # 任意フッター（売店下端の控えめな帯、一覧ビュー、SSR HTML へ出力）
  footer:
    text: "© 2026 Example Publishing"
    links:
      - label: サイトトップ
        href: /
      - label: プライバシーポリシー
        href: /privacy/
```

## 設定項目リファレンス

| キー | 既定値 | 説明 |
| --- | --- | --- |
| `title` | `本日の新聞` | サイト名（`<title>`・JSON-LD・単一ベイ見出し） |
| `description` | なし | メタ説明文と OGP 説明文 |
| `articlesDir` | `articles` | 媒体ディレクトリ群の親フォルダ |
| `outDir` | `dist` | 静的サイト出力先 |
| `siteUrl` | なし | サブパス含む公開ベース URL |
| `headFile` | なし | 全ページ `<head>` へ追記する HTML フラグメントの相対パス（Grimoire3D 互換） |
| `entryView` | 自動判定 | `stand` または `front-page` |
| `navigation.parentLink` | なし | 親サイト戻りピル（未設定時は非表示） |
| `navigation.headerLinks` | なし | ヘッダー補助リンク配列 |
| `navigation.footer` | なし | フッターテキストとリンク配列 |

## Google Tag Manager や追加の head タグ（`headFile`）

売店トップ・各媒体・各号・個別記事・アーカイブの全ページ `<head>` へ同じタグを差し込むには、`baiten.yml` に `headFile` を指定します（Grimoire3D の `headFile` と同一仕様です）。

```yaml
headFile: head.html
```

`baiten.yml` と同じディレクトリに `head.html` を置きます。

```html
<!-- Google Tag Manager の head スニペットを貼り付け -->
<!-- <meta name="google-site-verification" content="your-token"> -->
```

- 許可される要素は `<script>`・`<meta>`・`<link>`・`<style>`（および HTML コメント）です。
- `<title>`・`<base>`・`<link rel="canonical">`・`<link rel="icon">`・`<meta name="description">`・OGP タグなど Baiten3D が管理するタグはビルド時に自動で検出・拒否されます。
- `npx baiten3d serve` のローカルプレビュー時は、執筆中のアクセスが解析へ飛ばないよう `headFile` を自動スキップします。本番相当の差し込み確認は `npx baiten3d build` の出力を配信して行います。
