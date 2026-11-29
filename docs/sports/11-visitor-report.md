---
title: サブパス配置も親サイト往復も設定数行で完全攻略
subtitle: 既存ブログや3D空間配下の /baiten/ に置いても壊れない相対ルート解決
kicker: 導入レポート
publishedAt: "2026-11-29"
summary: ドメインルート以外のサブパス配置でも画像・JSON・SPA遷移・canonicalが破綻しない仕組みと、navigation.parentLinkによる親サイト戻り導線を紹介。
tags: [サブパス, navigation, 親サイト]
---

個人のポートフォリオやブログ、3D空間サイトの一角に売店を併設したいケースでは、ドメインルートではなく `/baiten/` のようなサブパス配下へ配置するのが一般的だ。Baiten3Dは全HTMLへ階層に応じた `<meta name="baiten-root">` を自動埋め込みするため、どの深さへ配置してもアセット取得やSPAの履歴遷移が一切狂わない。

さらに `baiten.yml` の `navigation.parentLink` に `{ label: "ホームへ戻る", href: "/" }` と書くだけで、売店ヘッダー左端に自然なすりガラスピルが現れ、読者が親サイトと売店をストレスなく往復できる。未設定時は一切表示されないため単体運用の見た目も損なわない。
