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
| 手前・大きめ虫眼鏡（ルーペ） | レンズを手前（画面高約 48%）に置き、8 行分の縦書き本文を一度に拡大して流し読み | [画面案](mockups/magnifier-closeup-large.jpg) / [実画面](comparisons/magnifier-closeup-large-live.webp) |
| 記事フォーカス拡大（180%） | 記事クリック（または SEO 直流入）で 3D カメラが寄り、ブロック内縦書きスクロールで長文熟読 | [画面案](mockups/article-focus-zoom-large.jpg) / [実画面](comparisons/article-focus-zoom-large-live.webp) / [スマホ実画面](comparisons/article-focus-zoom-mobile-live.webp) |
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
