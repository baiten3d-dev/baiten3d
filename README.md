# Baiten3D

Markdown と画像フォルダから、駅の売店（キオスク）に並ぶ **12 段組み 3D 日本式新聞・雑誌・週刊誌・1 ページ 1 画像コミック** を生成・公開できる React 19 ライブラリ＆ SEO 静的サイトジェネレータです。

- **公式ドキュメント兼ライブデモ（GitHub Pages）**: https://baiten3d-dev.github.io/baiten3d/

## 特徴

- **駅の売店（新聞ラック ⇔ 雑誌・週刊誌ラック）**：Blender Cycles 物理レンダリングの金属ラック・クローム保持ワイヤー・アルミ銘板へ、新聞と雑誌/週刊誌を横スライド式に陳列します。`displayOnRack` による陳列 ON/OFF（カテゴリー最新 1 冊保証・5 冊以上の自動多段棚）に対応。
- **新聞 12 段組み＆統一トークン設計**：ジャンル固有のハードコードを持たず、`accentColor`・`paperTint`・`masthead`・`photoTreatment`・`headlineStyle: photo-overlay` などの直交トークンであらゆる紙面を表現します。めくり時は自然紙端（デックルエッジ）付きの Three.js 弧長保存 3D シェーダーを遅延読込します。
- **雑誌・週刊誌・1 ページ 1 画像（漫画／写真集）**：表紙 1 枚絵（`cover.image`）と 2 段階可逆スライド⇔3D ヒンジ開閉、左開き横書き（ページ全体縦スクロール）と右開き縦書き（本文右→左スクロール）、`paginateBy: "h2"` 自動改ページ、`pages[]` による 1 ページ 1 画像展開、雑誌専用の「記事リーダー」を備えます。
- **サブパス配置＆親サイト行き来動線**：`siteUrl` にサブパス（例: `https://example.com/baiten/`）を指定するだけで `canonical`・`sitemap.xml`・相対 `baiten-root` が自動解決され、`navigation.parentLink` / `headerLinks` / `footer` で親サイトと自然に行き来できます。
- **AVIF デフォルト＆高速描画**：ラックや紙面の物理プレートおよび収録画像（表紙 1 枚絵・写真・漫画ページ）はすべて高圧縮な AVIF 形式を標準とし、WebP は AVIF では表現できない特殊ケースのみに限定します。
- **SEO 永久 URL ＆ Core Web Vitals 最適化**：記事ごとの恒久 URL（`/{pub}/{slug}/`）に全文・`canonical`・`NewsArticle`＋`BreadcrumbList` JSON-LD を出力し、通常号の自動押し出しや号外・特集号・全記事アーカイブ（`/{pub}/archive/`）を備えます。

## クイックスタート

```bash
npm install --save-dev baiten3d

# このリポジトリの公式ドキュメント兼デモをローカルで開く
npx baiten3d serve --project-dir . --port 4173

# 静的サイト一式を出力する（baiten.yml を自動読込）
npx baiten3d build --project-dir .
```

## 公式ドキュメント（本リポジトリ `docs/` に収録）

本リポジトリ直下の [`baiten.yml`](baiten.yml) と `docs/` 自体が Baiten3D で組まれた公式ドキュメント兼デモになっています。設定例は「最小構成」と「全項目コメント付きのフル構成」を併記しています。

- **新聞ラック（全 4 紙が Baiten3D 公式解説＆デモ紙面）**：
  - `docs/it-news/` — **『バイテン開発新報』**（リリースノート・設計仕様・号外・特集号）
  - `docs/sports/` — **『バイテン速報』**（スポーツ紙風の一面見出し＆実測ベンチマーク・高速性能解説）
  - `docs/economy/` — **『日刊バイテン経済』**（経済紙風の SEO・永久 URL・サブパス統合・AVIF 容量削減分析）
  - `docs/culture/` — **『夕刊バイテン』**（文化・夕刊紙風の紙面体験・Blender 質感・記事リーダー思想）
- **雑誌・週刊誌ラック**：
  1. `docs/getting-started/` — **『BAITEN3D 入門』**（導入・CLI・`baiten.yml` 最小＆フル構成・React 組み込み・操作ガイド）
  2. `docs/writing-syntax/` — **『組版・書き方ハンドブック』**（`index.md` 最小＆フル構成・12 段組み・雑誌組版・`paginateBy: "h2"`・AVIF 表紙 1 枚絵・`pages[]`・図表/Mermaid）
  3. `docs/publishing-guide/` — **『週刊バイテン』**（静的ビルド・GitHub Pages 公開・サブパス＆親サイト動線・`displayOnRack`・SEO 設計）
  4. `docs/comic-guide/` — **『まんがでわかる Baiten3D』**（全 8 ページ右開きフルカラー紹介漫画・`pages[]` による 1 ページ 1 画像コミック実例）

## 開発・検証コマンド

```bash
npm ci
npm run check
npm run typecheck
npm test -- --run
npm run build
node cli/cli.js build --project-dir .
```

開発規約の詳細は [CONTRIBUTING.md](CONTRIBUTING.md) を参照してください。
