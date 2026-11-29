---
title: baiten.yml 設定と親サイト動線
subtitle: サブパス配置や既存サイト（ブログ・3D空間）からの行き来を宣言的に定義する
kicker: CONFIGURATION
publishedAt: "2026-11-29"
author: Baiten3D 公式ドキュメント
summary: プロジェクト直下の baiten.yml でサイトタイトル・ディレクトリ・サブパス付き siteUrl・親サイトへの戻り動線（navigation）を一元管理できる。
tags:
  - baiten.yml
  - ナビゲーション
  - サブパス
---

## baiten.yml の基本設定

プロジェクトルートに `baiten.yml` を置くと、`serve` と `build` の両方が自動で読み込みます。すべての項目は任意で、未指定時は安全な既定値が使われます。

```yaml
title: 本日の新聞
description: ニュース・技術記事・特集誌を3D売店で読むメディアサイト
articlesDir: docs
outDir: dist-site
siteUrl: https://example.com/baiten/
entryView: stand

navigation:
  parentLink:
    label: ホームへ戻る
    href: /
  headerLinks:
    - label: GitHub
      href: https://github.com/baiten3d-dev/baiten3d
      external: true
  footer:
    text: "© 2026 Example"
    links:
      - label: プライバシー
        href: /privacy/
```

## 設定項目リファレンス

| キー | 既定値 | 説明 |
| --- | --- | --- |
| `title` | `本日の新聞` | サイト名。単一ベイやHTML `<title>`・JSON-LD に使用 |
| `description` | なし | メタ説明文と OGP 説明文 |
| `articlesDir` | `articles` | 媒体フォルダを格納するディレクトリ（例: `docs`） |
| `outDir` | `dist` | 静的サイトの出力先ディレクトリ（例: `dist-site`） |
| `siteUrl` | なし | 公開ベース URL。サブパス（`/baiten/` 等）を含めると canonical・sitemap へ自動反映 |
| `entryView` | 自動判定 | `stand`（駅売店）または `front-page`（先頭媒体を直開き） |
| `navigation.parentLink` | なし | 親サイトへ戻る動線。売店ヘッダー左端に表示（未設定時は非表示） |
| `navigation.headerLinks` | なし | 売店ヘッダー右の補助リンク配列（`external: true` で新規タブ） |
| `navigation.footer` | なし | 任意フッター（`text` と `links`）。売店では右下控えめピル、一覧・SSR ではフッター帯として描画 |

## ドメインルート以外（サブパス）での利用

既存ブログやポートフォリオ、3D 空間サイト配下の `/baiten/` や GitHub Pages の `/<repo>/` に置く場合でも、HTML 内の `<meta name="baiten-root">` が相対パス（`./` / `../../`）で自動解決されるため、コード変更は不要です。`navigation.parentLink` に `{ label: "トップへ戻る", href: "/" }` を設定しておけば、売店へ入った読者が迷わず元のサイトへ帰還できます。
