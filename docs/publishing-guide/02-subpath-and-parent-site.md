---
title: サブパス配置と親サイトからの行き来設計
subtitle: 既存ブログや3D空間の配下（/baiten/ 等）へ自然に組み込むための標準設定
kicker: サブパス設計
publishedAt: "2026-11-29"
author: Baiten3D 公式ドキュメント
summary: ドメインルート以外のサブパスへ配置するときの siteUrl・相対 baiten-root 解決と、navigation.parentLink / headerLinks / footer の活用法を解説する。
tags:
  - サブパス
  - 親サイト
  - navigation
---

## サブパスでも壊れない相対ベース解決

Baiten3D はドメインルート（`/`）専用ではありません。たとえば既存サイト配下の `https://example.com/baiten/` や、GitHub Pages の `https://org.github.io/repo/` のようにサブパスへ配置しても、専用コード一切なしでそのまま動作します。

ビルド時に全 HTML へ階層に応じた `<meta name="baiten-root" content="../../">` が出力され、ブラウザ側が初期 URL からベースパスを自動解決します。そのため AVIF 画像参照・`site-data.json` 取得・`search-index.json` 検索・ページめくり時の `history.replaceState` まですべてサブパス配下で完結します。

> 既存ドメインのサブパス配下へそのまま売店を置くことで、長年のドメイン評価と読者の回遊導線を分断せず統合維持できます。

## 親サイトと行き来する `navigation` 設定

既存ブログやポートフォリオ、3D 別荘の一角に置いたオブジェクトから売店へ遷移させる運用では、`baiten.yml` の `navigation` に戻る動線を宣言しておきます。

```yaml
siteUrl: https://example.com/baiten/
navigation:
  parentLink:
    label: トップへ戻る
    href: /
  headerLinks:
    - label: 書庫
      href: /library/
  footer:
    text: "© 2026 Example"
    links:
      - label: ホーム
        href: /
```

`parentLink` は売店ヘッダー左端へすりガラスピルとして横並びに収まるため、1 段ラックの非スクロール表示を一切崩しません。設定を省略した単体サイトでは何も描画されず、完全にクリーンな状態を保てます。

## 運用チェックと安全な URL 検証

- **自動プロトコル検証**：`navigation` に指定した全リンクはドメイン層の `isSafeNavigationHref()` が検証し、`http:`・`https:`・相対パスのみを許可して XSS を防ぎます。
- **canonical と sitemap 連動**：`siteUrl` にサブパスを含めておけば、全記事の `canonical`・OGP・`sitemap.xml` が自動で整合します。
- **外部リンクの自動属性**：外部オリジンへの `headerLinks` / `footer.links` には `target="_blank"` と `rel="noopener noreferrer"` が自動付与されます。
