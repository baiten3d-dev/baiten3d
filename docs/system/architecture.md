# Baiten3D システムアーキテクチャ・利用者シナリオ

## レイヤー構造（クリーンアーキテクチャ）

```mermaid
flowchart LR
  CLI["adapters/cli\n静的サイト生成・プレビュー"] --> APP["application/\nサイト編成・ルート解決"]
  REACT["adapters/react\nNewspaperViewer・3Dシーン"] --> APP
  APP --> DOM["domain/\n新聞社・面・ブロック組版規則"]
```

- **`src/domain/`**：フレームワーク非依存の純粋な型と組版ロジック。将来の `magazine` 拡張を見据え、`Publication`（定期刊行物）を基底概念とし、MVP では `format: "newspaper"` の縦書き右開きブロック割りを実装する。
- **`src/application/`**：複数の `Publication` からサイト全体（入口判定：売店 vs 一面直開き、個別記事 URL ルーティング、紙面割り当て）を組み立てるユースケース層。
- **`src/adapters/`**：React コンポーネント（`NewspaperViewer`）、WebGL/Three.js 3D 紙面・虫眼鏡レンダラ、CLI 静的 HTML 生成器。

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
