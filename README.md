# Baiten3D

Markdown 記事を、駅の売店（キオスク）に並ぶリアルな 3D 新聞・定期刊行物として公開・閲覧できるライブラリ＆静的サイトジェネレータです。

## 特徴

- **駅の売店（ニューススタンド）体験**：カテゴリごとに異なる新聞社（IT 情報紙・スポーツ紙・経済紙・カルチャー紙など）が売店のラックに並び、将来は週刊誌・雑誌も同じ棚へ並べられる設計です。
- **本物の日本式新聞（完全縦書き・右開き）**：右上縦題字、多段組、右から左への閲覧、左面を右へめくる 3D 紙面体験を前提としています。
- **2 段ハイブリッド拡大読み**：PC では「手前の大きめ虫眼鏡（ルーペ）」で紙面全体を保ったまま流し読みでき、記事クリックで 3D カメラが記事ブロックへ寄る「記事フォーカス拡大」で長文をストレスなく読めます。
- **SEO・静的配信前提**：記事ごとの固定 URL・静的 HTML・OGP・構造化データ（`NewsArticle` / `BlogPosting`）・初期 DOM 優先描画を軸にします。
- **2 つの提供形態**：CLI による静的サイト生成（`baiten3d serve` / `baiten3d build`）と、既存 React アプリ向けコンポーネント（`<NewspaperViewer />`）の両方を提供します。

## 必要環境

- Node.js 22 以上

## 開発の始め方

```bash
npm ci
npm run check
npm run typecheck
npm test -- --run
npm run build
```

CLI での静的ビルド・ローカルプレビュー（サンプルサイト）：

```bash
npm run build
node cli/cli.js build --project-dir examples/newsstand --out-dir /tmp/baiten-dist
node cli/cli.js serve --project-dir examples/newsstand --port 4173
```

## ドキュメント

- [要件・設計ベースライン](docs/requirements/overview.md)
- [アーキテクチャ・シナリオ](docs/system/architecture.md)
- [画面案と採用記録](docs/design/README.md)
- [開発ガイド・規約](CONTRIBUTING.md)
