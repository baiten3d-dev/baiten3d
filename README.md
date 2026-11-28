# Baiten3D

Markdown 記事を、駅の売店（キオスク）に並ぶリアルな **3D 日本式新聞（完全縦書き・右開き）** として公開・閲覧できる React 19 コンポーネントライブラリ＆ SEO 静的サイトジェネレータです。

## 特徴

- **駅の売店（ニューススタンド）体験**：カテゴリごとに異なる新聞社（`IT情報新聞`・`グリモアスポーツ`・`日刊設計経済`・`夕刊くらし新報` など）が Blender Cycles 物理レンダリングのブラッシュド金属ラック＆クロームワイヤーポケットに並び、検索と「売店 / 一覧」切替にも対応します。
- **本物の日本式新聞（完全縦書き・右開き・実写古紙プレート）**：実写の再生新聞紙プレートの上に `writing-mode: vertical-rl` 活字を `mix-blend-mode: multiply` で重ね、右開き見開き（1面右・2面左）、3 読書背景シーン（`morning-table`・`cafe-table`・`night-desk`）× 4 新聞社テーマ（`it-broadsheet`・`sports`・`economic`・`culture`）を描画します。
- **2 段ハイブリッド拡大読み（単一読書モード）**：PC では手前・大きめ光学虫眼鏡（Blender 物理ルーペ枠＋2.15×鮮明DOM拡大）で8行分の縦書きを流し読みでき、記事クリックで 180% 記事フォーカス拡大（縦書きスクロール熟読・倍率調整・目次ジャンプ・図表ライトボックス）へ遷移します。
- **右開き 3D 紙面めくり＆バックナンバー／全記事アーカイブ**：静止時は軽量 DOM（Core Web Vitals / Lighthouse 最適化）を保ち、めくり時のみ Three.js を遅延読込して滑らかな C カーブ紙面めくりを描画します。通常号の自動ロールオーバーに加え、`特集号`・`号外` の切替ドロワーと `/<pub>/archive/` 全記事索引シートを備えます。
- **SEO・静的配信前提**：記事ごとの恒久不変 URL（`/<pub>/<slug>/`）に本文全文と自己参照 `canonical`・`NewsArticle`＋`BreadcrumbList` JSON-LD・OGP を一本化し、最新号・号別・アーカイブページには抜粋とリンクのみを載せることで重複コンテンツを防ぎます。

## インストール

```bash
npm install baiten3d
```

- 必要環境：Node.js 22 以上、React 19（ライブラリ利用時）

## 1. CLI で静的サイトを生成・プレビューする

```bash
# ローカルプレビュー（gzip配信・ファイル監視・ライブリロード）
npx baiten3d serve --project-dir examples/newsstand --port 4173

# SEO最適化済み静的サイト一式を出力
npx baiten3d build \
  --project-dir examples/newsstand \
  --out-dir dist \
  --site-url https://news.example.com
```

### `baiten.yml` 設定例

```yaml
title: 本日の新聞
description: Markdown記事をリアルな3D新聞として読めるニューススタンド
articlesDir: articles
outDir: dist
siteUrl: https://news.example.com
entryView: stand
entryZoomAnimation: subtle
```

各新聞社フォルダ（`articles/<publication-id>/index.md`）で `theme`（`it-broadsheet` / `sports` / `economic` / `culture`）・`scene`（`morning-table` / `cafe-table` / `night-desk`）・`editions`（`special` / `extra`）・`sheets`（段組レイアウト）を定義できます。

## 2. React 19 アプリへ組み込む

```tsx
import "baiten3d/styles.css";
import {
  ArchiveIndexView,
  NewspaperViewer,
  NewsstandView,
  composeSite,
} from "baiten3d";

const site = composeSite(
  [
    {
      config: {
        id: "it-news",
        title: "IT情報新聞",
        category: "IT・技術",
        format: "newspaper",
        theme: "it-broadsheet",
        scene: "morning-table",
      },
      articles: [
        {
          slug: "webgpu-era",
          file: "webgpu-era.md",
          title: "次世代Web出版が本格始動",
          publishedAt: "2026-11-28",
          summary: "Markdownから立体紙面を自動組版する。",
          body: "記事本文をここへ記述します。",
        },
      ],
    },
  ],
  { title: "本日の新聞" }
);

export function App() {
  return <NewsstandView site={site} />;
  // または <NewspaperViewer publication={site.publications[0]} />
  // または <ArchiveIndexView publication={site.publications[0]} />
}
```

## 開発・検証コマンド

```bash
npm ci
npm run check
npm run typecheck
npm test -- --run
npm run build
```

## ドキュメント

- [要件・設計ベースライン](docs/requirements/overview.md)
- [アーキテクチャ・シナリオ](docs/system/architecture.md)
- [画面案と実画面比較・Lighthouse計測記録](docs/design/README.md)
- [開発ガイド・規約](CONTRIBUTING.md)
