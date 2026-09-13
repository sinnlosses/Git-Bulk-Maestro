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

## 次にやること

`develop/tasks.json` は空。まず `develop/direction.md` に要件を書き、`/plan-tasks` で
タスク化する。最初に決めるべきは `docs/architecture.md`「まだ決まっていないこと」の
うち**提供する一括操作**と**対象リポジトリ定義のフォーマット**の2点。

## 未解決

- 提供する一括操作の範囲が未決。CLI のサブコマンドと Web の操作画面は、これが決まるまで
  作らない
- GitHub / GitLab の API クライアントの選定が未決(`core` がブラウザで動く必要がある)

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
