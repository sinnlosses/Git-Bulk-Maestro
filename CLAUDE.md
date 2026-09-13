# リポジトリ全体のコーディング規約

パッケージ固有のルールは各パッケージの `CLAUDE.md`(例: `packages/web/CLAUDE.md`)に置く。
ここには全パッケージ共通のルールを置く。

| 知りたいこと                     | 正典                                                   |
| -------------------------------- | ------------------------------------------------------ |
| 設計の全体像・構成の規約         | [docs/architecture.md](docs/architecture.md)           |
| 何を作るか(要件)                 | [docs/requirements.md](docs/requirements.md)           |
| 用語(使う語と使わない語)         | [CONTEXT.md](CONTEXT.md)                               |
| 用語とコード上の識別子の対応     | [docs/glossary.md](docs/glossary.md)                   |
| ここにあるルールの**理由と例外** | [docs/coding-standards.md](docs/coding-standards.md)   |
| タスク運用のプロジェクト固有の値 | [docs/workflow.md](docs/workflow.md)                   |

## 構成

pnpm workspaces のモノレポ(`pnpm-workspace.yaml`)。パッケージ間の依存は
`workspace:*` で張る。依存は一方向で、`cli` と `web` が `core` に依存する。
`core` は逆方向に依存しない。

```
packages/core/  # フォージ非依存のドメイン + GitHub/GitLab アダプタ
packages/cli/   # commander ベースの CLI(bin: gbm)
packages/web/   # Next.js Static Export の Web UI
```

## `core` はフォージ非依存を保つ

GitHub と GitLab の差分は `packages/core/src/forge/` のアダプタに閉じ込め、それ以外の
`core` のコードと `cli` / `web` からは `ForgeKind` と共通インターフェース越しにしか
触らない。「GitHub のときだけ」の分岐を呼び出し側に書かない。

## `core` は Node 専用 API を使わない

`web` は静的エクスポート(サーバーを持たない)なので、`core` はブラウザでも動く必要がある。
`fs` / `path` / `process` を `core` で直接使わず、ファイル読み書きや環境変数の参照は
呼び出し側(`cli`)から注入する。

## 検証コマンド

```sh
pnpm check   # lint + typecheck + test。受け入れ判定はこれを通すこと
pnpm format  # biome format --write
```

## 依存の置き場

pnpm は依存を hoist しないので、**パッケージの中で使うものはそのパッケージの
`package.json` に書く**(root にあるから動く、に頼らない)。例外は、リポジトリ全体に
掛けるツール(biome・vitest)で、これは root にだけ置き root のスクリプトから走らせる。
テストは root の `pnpm test`(vitest)が全パッケージ分を拾うので、各パッケージに
`test` スクリプトは置かない。

pnpm は依存のビルドスクリプトを既定で実行せず、**未解決のものが残ると `pnpm install`
自体が失敗する**(`ERR_PNPM_IGNORED_BUILDS`)。許可/拒否は `pnpm-workspace.yaml` の
`allowBuilds` に `<パッケージ名>: true|false` で明示する(現在は `esbuild: true` のみ)。

## タスク運用

`develop/tasks.json`・`develop/progress.md`・`develop/direction.md` で管理する。
ルールの正典は `task-workflow` スキル、プロジェクト固有の値は
[develop/workflow.json](develop/workflow.json) と [docs/workflow.md](docs/workflow.md)。
ユーザーからの指示は `develop/direction.md` に溜め、`/plan-tasks` でタスク化してから
`/next-task` で進める。**コードとドキュメントにタスクIDを書かない**(理由は
[docs/coding-standards.md](docs/coding-standards.md)「タスク番号を書かない」)。
