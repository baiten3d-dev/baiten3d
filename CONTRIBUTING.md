# Baiten3D 開発ガイド（CONTRIBUTING）

この文書は Baiten3D の開発ルール・アーキテクチャ方針・運用作法の正本です。

## ブランチ戦略（Git Flow）

| ブランチ | 役割 | 起点 | マージ先 |
| --- | --- | --- | --- |
| `main` | リリース履歴 | - | - |
| `develop` | 開発統合（既定ブランチ） | `main` | `main` |
| `feature/*` | 機能開発 | `develop` | `develop` |
| `fix/*` | バグ修正 | `develop` | `develop` |
| `hotfix/*` | 緊急本番修正 | `main` | `main` + `develop` |
| `chore/*` | 整備・設定 | `develop` | `develop` |
| `docs/*` | ドキュメント更新 | `develop` | `develop` |
| `release/*` | リリース準備 | `develop` | `main` + `develop` |

- `main`・`develop` への直接 push は禁止し、必ず Pull Request 経由でマージします。
- コミットメッセージは Conventional Commits 形式（日本語可）を使います。

## アーキテクチャ原則

機能単位の整理と、外側から内側への単方向依存（クリーンアーキテクチャ）を守ります。

```text
src/
├── domain/        # 純粋な型・紙面ブロック組版規則（外部フレームワークへ依存しない）
├── application/   # サイト編成・記事解決・検索/SEO ユースケース（domain のみ参照）
└── adapters/      # React コンポーネント・3D レンダラ・CLI・静的 HTML 出力
```

- `src/domain/` から `src/application/`・`src/adapters/`・React・Three.js・Node.js I/O への import は禁止です。
- この依存境界は `tests/architecture/dependency-boundary.test.ts` で機械的に検証します。

## 開発コマンド

```bash
npm run check       # Biome lint + format チェック
npm run check:fix   # Biome 自動修正
npm run typecheck   # TypeScript 型チェック
npm test -- --run   # Vitest 全テスト実行
npm run build       # ライブラリ＋型定義ビルド
```

## 画面設計と UI 確認

- 画面を伴う機能開発は、先に完成形に近い 3 サイズ画面案（1920×1080 / 1280×720 / 390×844）を `docs/design/` へ残して合意してから実装します。
- 関連正本：[要件概要](docs/requirements/overview.md) / [システム設計](docs/system/architecture.md) / [画面案](docs/design/README.md)
