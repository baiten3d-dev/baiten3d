# Baiten3D システムアーキテクチャ・利用者シナリオ

## レイヤー構造（クリーンアーキテクチャ）

```mermaid
flowchart LR
  CLI["adapters/cli\n静的サイト生成・プレビュー"] --> APP["application/\nサイト編成・ルート解決"]
  REACT["adapters/react\nNewspaperViewer・3Dシーン"] --> APP
  APP --> DOM["domain/\n新聞社・面・ブロック組版規則"]
```

- **`src/domain/`**：フレームワーク非依存の純粋な型と組版ロジック。将来の `magazine` 拡張を見据え、`Publication`（定期刊行物）を基底概念とし、MVP では `format: "newspaper"` の縦書き右開きブロック割りと複数号（通常号の自動押し出し・特集号・号外）の編成を実装する。
- **`src/application/`**：複数の `Publication` からサイト全体（入口判定：売店 vs 一面直開き、個別記事の永久不変 URL・号ルート生成）を組み立てるユースケース層。
- **`src/adapters/`**：
  - `adapters/markdown/`: YAML front matter 解析・GFM Markdown→サニタイズ済み HTML 変換・コード/表/Mermaid/画像の横組み囲み図表ボックス化
  - `adapters/fs/`: `baiten.yml` と `articles/<新聞社>/` の走査・ローカルアセット存在検証
  - `adapters/react/`: React コンポーネント（`NewspaperViewer` 等）および WebGL/Three.js 3D レンダラ
  - `cli/`: 静的 HTML 生成・開発プレビューサーバー

## URL 構造と `canonical` 方針

| URL | 役割 | `canonical` と本文出力 |
| --- | --- | --- |
| `/` | 駅売店（複数媒体時）または代表紙の最新号（単媒体時） | 自己参照・各紙の見出し抜粋 |
| `/<pub>/` | 対象新聞社の**最新号**（1 クリックで食卓へ展開） | 自己参照・掲載記事の抜粋＋個別記事リンク |
| `/<pub>/archive/` | 対象新聞社の**全号・全記事アーカイブ**（新着順・号種別） | 自己参照・一覧リンク |
| `/<pub>/editions/<id>/` | 過去号・特集号（`special`）・号外（`extra`）の紙面 | 自己参照・掲載記事の抜粋＋個別記事リンク |
| `/<pub>/<slug>/` | **個別記事の永久不変 URL**（SEO の正本） | 自己参照・**記事全文**＋`NewsArticle` JSON-LD＋`sitemap.xml` 登録 |

## 主要な利用者シナリオ

### シナリオ 1：トップから新聞社を選んで読む（売店 → 一面 → 虫眼鏡 → 記事拡大 → めくり）

```mermaid
sequenceDiagram
  actor Reader as 読者
  participant Stand as 駅売店（/）
  participant Spread as 紙面見開き（食卓）
  participant Focus as 記事フォーカス拡大

  Reader->>Stand: サイトトップを開く
  Stand-->>Reader: 複数新聞社が並ぶ駅売店ラックを表示
  Reader->>Stand: IT情報新聞をクリック
  Stand->>Spread: 一面・二面の右開き見開きを開く
  Reader->>Spread: 手前大きめ虫眼鏡で紙面を流し読み
  Reader->>Spread: 気になる記事ブロックをクリック
  Spread->>Focus: 3Dカメラが対象記事へ寄り、ブロック内縦書きスクロールで熟読
  Reader->>Focus: Esc / 紙面全体へ戻る
  Focus->>Spread: 全体見開きへ引き、左面をめくって3–4面へ進む
```

### シナリオ 2：検索エンジンから個別記事 URL へ直接着地する（SEO 流入）

```mermaid
sequenceDiagram
  actor Searcher as 検索ユーザー
  participant HTML as 静的HTML（/<pub>/<slug>/）
  participant Focus as 記事フォーカス拡大
  participant Spread as 紙面全体

  Searcher->>HTML: 検索結果から記事URLを開く
  HTML-->>Searcher: DOM優先で記事本文・縦題字・食卓背景を即時表示（LCP最適化）
  HTML->>Focus: 背面で3D紙面・操作レイヤーを統合
  Searcher->>Focus: 記事ブロック内で全文を読む
  Searcher->>Spread: 「紙面全体へ戻る」をクリックして一面・関連記事へ回遊
```
