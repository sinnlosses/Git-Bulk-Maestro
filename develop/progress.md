# 進捗

## 完了したこと

### 2026-09-13 プロジェクトのガワを作成

`directory.txt` のディレクトリ構造を下敷きに、モノレポのガワを作成した(タスク運用の
開始前の作業なのでタスクIDは振っていない)。

- ルート: `package.json`・`pnpm-workspace.yaml`(pnpm workspaces)・`biome.json`
  (推奨プリセットのみ)・`tsconfig.base.json`・`CLAUDE.md`・`README.md`・
  `docs/architecture.md`
- `packages/core`: `RepositoryRef` などのドメイン型と一括実行エンジン `runBulk`、
  フォージアダプタの境界(`src/forge/`)
- `packages/cli`: commander ベースの `gbm`。サブコマンドの登録口は空
- `packages/web`: Next.js Static Export。ヘッダー/サイドバー/コマンドパレット/テーマ
  切り替えまでの骨組み
- 検証: `pnpm check`(lint + typecheck + test)と `pnpm build`(Next.js の静的エクスポート)

### 2026-09-13 要件定義(縦1本ぶん)

デザインの仮モデル `docs/Git-Bulk-Maestro.html` を展開して読み取り、ユーザーへの聞き取りを
6ラウンド行って要件を確定した(タスク運用の開始前の作業なのでタスクIDは振っていない)。

- `docs/glossary.md`: 用語の正典(フォージ / 接続 / Namespace / ChangeRequest / CiRun ほか)
- `docs/requirements.md`: 前提と範囲、画面と CLI の対応、接続設定・Namespace 選択・
  ダッシュボード・タグ作成・実行の共通仕様
- `docs/adr/0001-single-active-connection.md`: 有効な接続は常に1つ
- `docs/adr/0002-small-scale-first.md`: 想定10〜20リポジトリ。キャッシュ・ページング・
  セットを作らない
- `docs/design-mock.md`: 仮モデルの展開手順と読み取り結果、確定要件とのズレ
- 検証: `pnpm check`(lint + typecheck + test 3件)

## 次にやること

`develop/tasks.json` に T-001 〜 T-016 を登録済み(すべて `todo`)。依存の起点は次の2件で、
どちらも `loopable: "N"` なのでユーザーのいるセッションで進める。

- **T-001**(opus): core に `ForgeAdapter` のインターフェースとドメイン型を定義する
- **T-002**(opus): フォージ API クライアントの方式を決めて ADR に記録する

この2件が終わると T-003 以降(接続テスト → Namespace → ダッシュボード → タグ作成 → 実行基盤
→ 履歴)が解ける。

## 未解決

- **フォージ API クライアントの選定**(T-002)。`core` がブラウザで動く必要があるため
  Node 専用 SDK は選べない
- 差分レポートの出力形式(CSV / PDF / Markdown)。今回の縦1本の範囲外
- ブランチ・タグ検索の正規表現の扱い。同じく範囲外

## 注意

- `packages/web` は静的エクスポート。サーバーサイドの仕組み(Route Handlers・
  Server Actions・`next/image` の最適化)は使えない
- `core` に Node 専用 API(`fs`/`path`/`process`)を持ち込まない。ブラウザでも動かす
- パッケージマネージャは pnpm 11 系(`packageManager: pnpm@11.26.0`)。npm では vitest の
  peer 解決で npm 11.1.0 の既知の不具合(`Cannot read properties of null (reading 'edgesOut')`)
  に当たるため、`npm install` に戻さない
- ビルドスクリプトの許可キーは pnpm 11 で `onlyBuiltDependencies`(配列)から
  `allowBuilds`(`名前: true|false` のマップ)に変わった。pnpm 10 は `allowBuilds` を解釈しない
  ので、`packageManager` の固定を外さないこと(この環境では `pnpm` が `packageManager` を見て
  11.26.0 に切り替わる)
- pnpm は hoist しないので、パッケージ内で使う依存はそのパッケージの `package.json` に書く。
  biome・vitest は全体に掛けるツールなので root だけに置いている
- pnpm はビルドスクリプトを既定で実行せず、未解決のものが残ると `pnpm install` が
  `ERR_PNPM_IGNORED_BUILDS` で失敗する。許可/拒否は `pnpm-workspace.yaml` の `allowBuilds` に
  `<パッケージ名>: true|false` で書く(現在は `esbuild: true` のみ)
- サイドバーとコマンドパレットは `packages/web/lib/navGroups.ts` を共有している。
  画面を足すときは `app/` のルートと `NAV_GROUPS` を同時に更新する
