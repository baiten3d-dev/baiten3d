---
title: React アプリへの直接組み込み
subtitle: 既存の Vite / Next.js / React プロジェクト内で売店やビューアを部品として使う
kicker: REACT SDK
publishedAt: "2026-11-29"
author: Baiten3D 公式ドキュメント
summary: baiten3d は静的サイト生成CLIだけでなく、composeSite・NewsstandView・NewspaperViewer・MagazineViewer をエクスポートする React ライブラリとしても利用できる。
tags:
  - React
  - TypeScript
  - 組み込み
---

## エクスポートされるコンポーネント

CLI の静的生成に加えて、自前の React アプリケーションへ直接マウントすることもできます。

```tsx
import "baiten3d/style.css";
import {
  composeSite,
  NewsstandView,
  NewspaperViewer,
  MagazineViewer,
} from "baiten3d";

const site = composeSite(sources, {
  title: "テック売店",
  navigation: {
    parentLink: { label: "ホームへ戻る", href: "/" },
  },
});

export function KioskPage() {
  return (
    <NewsstandView
      site={site}
      onSelectPublication={(pubId, editionId) => {
        console.log("選択:", pubId, editionId);
      }}
    />
  );
}
```

## ビューアの自動判別

`NewspaperViewer` は渡された `publication.config.format` を見て、`"magazine"` であれば自動的に `MagazineViewer` へ委譲します。したがって呼び出し側は新聞か雑誌かを分岐する必要がなく、単一のビューア入口で両フォーマットを統一的に扱えます。
