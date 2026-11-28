# Baiten3D 画面案と採用記録

初回コンセプト検討および `/grill-me` で合意した画面案（大型モニター基準）をここに記録します。

## 採用ベースライン（v3：駅キオスク × 朝の食卓 × 完全縦書き右開き × 2段拡大読み）

| 画面 | 用途・状態 | 画像 |
| --- | --- | --- |
| 駅売店（キオスク） | カテゴリ＝新聞社（4 紙）が並ぶ入口 | [station-kiosk-large.jpg](mockups/station-kiosk-large.jpg) |
| 朝の食卓・一面見開き | `IT情報新聞` の完全縦書き・右開き俯瞰 | [morning-table-spread-large.jpg](mockups/morning-table-spread-large.jpg) |
| 虫眼鏡（ルーペ）モード | 紙面全体を保ったまま光学拡大で流し読み（※実装時はレンズをさらに手前・大きめにして視野を広げる） | [magnifier-large.jpg](mockups/magnifier-large.jpg) |
| 記事フォーカス拡大 | 記事クリックで 3D カメラが寄り、ブロック内縦書きスクロールで長文熟読 | [article-focus-zoom-large.jpg](mockups/article-focus-zoom-large.jpg) |
| 右開き 3D 紙面めくり | 食卓上で左面（二面）が右へめくれて四面が現れるキーフレーム | [morning-table-pageturn-large.jpg](mockups/morning-table-pageturn-large.jpg) |

## 参考（他テーマ・モバイル構成）

| 画面 | 補足 | 画像 |
| --- | --- | --- |
| スポーツ紙テーマ（`グリモアスポーツ`） | 同一フレームワーク上でのスポーツ紙表現例 | [sports-paper-large.jpg](mockups/sports-paper-large.jpg) |
| スマートフォン四つ折り単面 | 390×844 縦長・単面俯瞰（タップで記事拡大、横スワイプで面送り） | [mobile-folded-sheet.jpg](mockups/mobile-folded-sheet.jpg) |

## 次の画面案タスク

- 虫眼鏡を手前・大きめにした更新案の作成
- 駅売店・食卓見開き・記事拡大のノートPC（1280×720）とスマートフォン（390×844）の 3 サイズ揃え
- 喫茶店（`cafe-table`）・夜のデスク（`night-desk`）背景シーンの画面案
