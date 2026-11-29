# Baiten3D 画面案と採用記録（最終ベースライン）

「眺める」モードを廃した**単一読書モード**、**手前・大きめ虫眼鏡＋記事フォーカス拡大の 2 段ハイブリッド**、および **4 新聞社 × 3 読書背景シーン × 3 サイズ**の採用画面案一式です。実装時は実ブラウザのキャプチャとこれら画面案を見比べて、見分けがつかない品質を基準にします。

## 1. 駅売店（ニューススタンド）— 3 サイズ

| 1920×1080（大型モニター） | 1280×720（ノートPC） | 390×844（スマートフォン） |
| --- | --- | --- |
| [画面案](mockups/station-kiosk-large.jpg) / [実画面](comparisons/kiosk-large-live.webp) | [画面案](mockups/station-kiosk-laptop.jpg) / [実画面](comparisons/kiosk-laptop-live.webp) | [画面案](mockups/station-kiosk-mobile.jpg) / [実画面](comparisons/kiosk-mobile-live.webp) |

## 2. 朝の食卓・一面見開き（`IT情報新聞`・単一読書モード）— 3 サイズ

| 1920×1080（大型モニター） | 1280×720（ノートPC） | 390×844（スマートフォン・上部1行UI） |
| --- | --- | --- |
| [画面案](mockups/morning-table-spread-large.jpg) / [実画面](comparisons/morning-table-spread-large-live.webp) | [画面案](mockups/morning-table-spread-laptop.jpg) / [実画面](comparisons/morning-table-spread-laptop-live.webp) | [画面案](mockups/morning-table-spread-mobile.jpg) / [実画面](comparisons/morning-table-spread-mobile-live.webp) |

## 3. 2 段ハイブリッド拡大読み ＆ 右開き 3D 紙面めくり

| 画面・状態 | 設計ポイント | 画像 |
| --- | --- | --- |
| 大型光学虫眼鏡（ルーペ） | 2〜3回り大型の広視野レンズ（最大 680px）で本文を 12.5〜16px の自然な読みやすさへ拡大し、紙面を滑らせて流し読み | [画面案](mockups/magnifier-closeup-large.jpg) / [実画面](comparisons/magnifier-closeup-large-live.webp) |
| 同レイアウト記事拡大（既定 130%＋新聞切り抜き） | 別レイアウトへ切り替えず実紙面DOMへそのままカメラが寄り（既定 130%・115–210%調整）、収まりきらない長文・全図表はギザギザ紙端の「新聞切り抜き」モーダルで全文熟読 | [画面案](mockups/article-focus-zoom-large.jpg) / [実画面](comparisons/article-focus-zoom-large-live.webp) / [スマホ実画面](comparisons/article-focus-zoom-mobile-live.webp) |
| 右開き 3D 紙面めくり | 単一読書モードのまま、左面（二面）が左端から滑らかな C カーブを描いて右へめくれる | [画面案](mockups/morning-table-pageturn-large.jpg) / [実画面](comparisons/morning-table-pageturn-large-live.webp) |
| バックナンバー・号切替（PC） | 新聞索引カード調の右ドロワーで `すべて / 通常号 / 特集号 / 号外` を即持ち替え | [画面案](mockups/backnumber-drawer-large.jpg) / [実画面](comparisons/backnumber-drawer-large-live.webp) |
| バックナンバー・号切替（スマホ） | 親指で操作しやすい新聞紙ボトムシートから号外・特集号・過去号を切替 | [画面案](mockups/backnumber-sheet-mobile.jpg) / [実画面](comparisons/backnumber-sheet-mobile-live.webp) |
| 全記事アーカイブ・記事索引（PC） | `/archive/` で 500 記事規模でも高速に検索・期間/号種別フィルタできる縮刷版索引シート | [画面案](mockups/archive-index-desktop.jpg) / [実画面](comparisons/archive-index-desktop-live.webp) |
| 全記事アーカイブ・記事索引（スマホ） | 親指操作しやすい 1 カラム記事索引シート＋ページネーション | [画面案](mockups/archive-index-mobile.jpg) / [実画面](comparisons/archive-index-mobile-live.webp) |

## 4. 全 4 新聞社テーマ × 全 3 読書背景シーン

| 読書背景シーン | 新聞社テーマ例 | 画像 |
| --- | --- | --- |
| `morning-table`（朝の食卓） | `it-broadsheet`（`IT情報新聞`） | [画面案](mockups/morning-table-spread-large.jpg) / [実画面](comparisons/morning-table-spread-large-live.webp) |
| `cafe-table`（落ち着いた喫茶店） | `culture`（`夕刊くらし新報`） | [画面案](mockups/cafe-table-spread-large.jpg) / [実画面](comparisons/cafe-table-spread-large-live.webp) |
| `night-desk`（静かな夜の書斎デスク） | `economic`（`日刊設計経済`） | [画面案](mockups/night-desk-spread-large.jpg) / [実画面](comparisons/night-desk-spread-large-live.webp) |
| スポーツ紙テーマ参考 | `sports`（`グリモアスポーツ`）※上部トグルは単一読書モードへ統一 | [画面案](mockups/sports-paper-large.jpg) / [実画面](comparisons/sports-paper-large-live.webp) |

## 5. Lighthouse 計測結果（実ビルド・gzip配信）

`examples/newsstand` を `baiten3d build` で静的出力し、gzip 圧縮配信に対して Lighthouse（Desktop / Mobile）を全 4 画面種別で実測した結果です。

| 環境 | 対象ページ | Performance | Accessibility | Best Practices | SEO | CLS | LCP |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: |
| Desktop | 駅売店（`/`） | **100** | **100** | **100** | **100** | `0.0098` | `584 ms` |
| Desktop | 一面見開き（`/it-news/`） | **100** | **100** | **100** | **100** | `0.0000` | `485 ms` |
| Desktop | 記事フォーカス（`/it-news/webgpu-era/`） | **100** | **100** | **100** | **100** | `0.0058` | `485 ms` |
| Desktop | 全記事アーカイブ（`/it-news/archive/`） | **100** | **100** | **100** | **100** | `0.0000` | `444 ms` |
| Mobile | 駅売店（`/`） | **98** | **100** | **100** | **100** | `0.0158` | `2,477 ms` |
| Mobile | 一面見開き（`/it-news/`） | **97** | **100** | **100** | **100** | `0.0000` | `2,628 ms` |
| Mobile | 記事フォーカス（`/it-news/webgpu-era/`） | **99** | **100** | **100** | **100** | `0.0093` | `2,255 ms` |
| Mobile | 全記事アーカイブ（`/it-news/archive/`） | **99** | **100** | **100** | **100** | `0.0000` | `2,102 ms` |

## 6. SEO（JS 無効閲覧）＆ `npm pack` 外部 React 19 組み込み検証

- **JS 無効時のセマンティック HTML・SEO 検証（Playwright `javaScriptEnabled: false`）**：
  - `/`：`WebSite` JSON-LD、自己参照 `canonical`、`h1: 本日の新聞`
  - `/it-news/`：`CollectionPage` JSON-LD、自己参照 `canonical`、抜粋＋リンクのみ（本文重複なし）
  - `/it-news/webgpu-era/`：`NewsArticle`＋`BreadcrumbList` JSON-LD、自己参照 `canonical`、本文全文の完全可読を確認
  - `/it-news/archive/`：`CollectionPage` JSON-LD、全記事クローラ索引を確認
  - `sitemap.xml`：全 41 URL を出力
- **`npm pack` パッケージ検証（外部 React 19 プロジェクト）**：
  - 生成 tarball（`baiten3d-0.1.0.tgz`）を独立した React 19 環境へインストール
  - CLI：`npx baiten3d --version`（`0.1.0`）および `npx baiten3d build` による 41 HTML / 4 画像 / 25 検索エントリ出力を確認
  - React 19 ライブラリ：`baiten3d` からの `NewsstandView`・`NewspaperViewer`・`ArchiveIndexView`・`composeSite` および `baiten3d/styles.css` の読み込み・SSR 描画を確認

## 7. 実物新聞準拠 12段組み（`broadsheet-12dan`）＆ 全4面紙面めくり検証（Issue #22）

- **実物新聞準拠の 6列×12段グリッド（`broadsheet-12dan`）**：
  - 一面は右上3段のコンパクト題字＋直下3段のクリック可能「きょうの紙面」面送りインデックス＋アタマ／カタ／ハラ＋最下部横長2段の一面コラム（電脳春秋・設計春秋・夕陽随想）で構成し、スポーツ紙は T 字型上部横帯＋写真重ね縦書き袋文字見出しを実装。
  - 各ブロックは面積に応じた 12段組みの多段 `段罫` と安全な文字数予算を自動算出し、1920×1080・1280×720・390×700 の全 4 紙・全 4 面で幾何はみ出し 0 件（Playwright 実測）を確認。
- **PC・モバイル紙面めくり操作（全4面）**：
  - 下部ナビゲーションバーを常に新聞の紙面めくり専用（`次の面へ` / `前の面へ`）へ統一。
  - PC 見開きでは `1–2面 ⇄ 3–4面` の 3D 紙面めくり、モバイル単面では `1面 ⇄ 2面 ⇄ 3面 ⇄ 4面` の 1 面送りおよび一面「きょうの紙面」からの直接ジャンプを実ブラウザで確認。

## 8. Grimoire3D 方式 3D 物理紙面めくり・ライトボックス体験・縦書き組版修正（Issue #24）

- **Grimoire3D 相当のピクセル完全一致・弧長保存 3D 紙面めくり**：
  - `src/adapters/react/sheetInk.ts`（`html-to-image` 遅延読込）で表裏の実紙面 DOM をキャプチャし、`NewspaperTurn3D` で `.baiten-spread` と 0px 誤差で一致する弧長保存 C/S カーブメッシュ・対角コーナーしなり・動的曲面落とし影シェーダーを実装（PC 見開き・モバイル単面ともに対応）。
- **ライトボックス中心の直感的な拡大体験**：
  - 記事クリックを別ページ遷移させず新聞切り抜きライトボックスとして紙面上へ展開し、写真・図表クリックは `FigureLightbox` で全体表示（PC/モバイル共通で枠外クリック／タップ・`Esc` で即座に閉じる）。
- **12段組み組版・紙端配置の修正**：
  - `.baiten-inner-block`／`.baiten-12dan-bottom-column`／`.baiten-12dan-masthead` に `direction: ltr` を明示し、縦書き最終行の下寄せ・句読点反転を根絶。
  - 一面題字ボックス（`IT情報新聞`＋`一面`）の縦積み中央揃え、`.baiten-spread` 上端マージン確保による紙欠け浮きの解消、短段写真重ねブロック・下部二重罫コラムの下端余白を確保。

## 9. 3 読書体験の両立・虫眼鏡画面内クランプ・孤立見出し＆一面コラム修正（Issue #26）

- **3 種類の読書体験を明確に両立**：
  - 記事クリック＝インプレイス `記事拡大`（既定 130%、115〜210% 調整・2D パン・目次ジャンプ・対象外クリック／`Esc` で復帰・URL 非遷移）、切り抜きボタン＝`新聞切り抜き` モーダル（枠外クリック／`Esc` 閉）、写真・図表クリック＝`FigureLightbox`（全体表示・枠外クリック閉）、さらに広視野の `虫眼鏡` モードを共存。
- **大型虫眼鏡の案A（画面内クランプ）＆ブラウザカーソル非表示**：
  - 拡大中心は紙面最下端（電脳春秋等）まで 1:1 追従しつつ、レンズ本体の表示位置のみステージ枠内へクランプして見切れを解消し、レンズ上は `cursor: none` で中央の虫眼鏡アイコン干渉を除去。
- **孤立見出しバグ解消＆一面コラムの右端揃え修正**：
  - `splitUnitsIntoTiers` で見出しが単独の段へ孤立しないよう必ず後続段落へ結合し、2 列高段ブロックでも表を表示可能にして「実測パフォーマンス指標」1 行孤立を解消。
  - `<button>` の既定中央寄せを内側 `.baiten-12dan-bottom-column__flow` で解除し、一面下部コラム（電脳春秋・設計春秋・夕陽随想）を実物新聞並みの分量＋完全右端起点で組版。
