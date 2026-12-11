# Git Bulk Maestro

GitHub と GitLab 上の**複数リポジトリに対する操作を一括で実行する**、チームで共有して使うツール。
CLI(`gbm`)と、ブラウザだけで動く静的な Web UI の両方を提供し、両者は同一のコアロジック
(`packages/core`)を共有する。

何を作るかは [docs/requirements.md](docs/requirements.md)、用語は [docs/glossary.md](docs/glossary.md)、
構造と未決事項は [docs/architecture.md](docs/architecture.md) を参照。

## 構成

pnpm workspaces のモノレポ(`pnpm-workspace.yaml`)。

```
packages/
  core/   # プラットフォーム非依存のドメイン + GitHub/GitLab アダプタ・一括実行エンジン
  cli/    # commander ベースの CLI(core に依存)
  web/    # Next.js Static Export の Web UI(core に依存)
```

## セットアップ

pnpm 11 系を使う(`package.json` の `packageManager` で固定)。入っていなければ
`corepack enable` か `npm i -g pnpm@11` で用意する。

```sh
pnpm install
```

## CLI

```sh
pnpm --filter @git-bulk-maestro/cli dev --help
```

サブコマンドは未登録(`packages/cli/src/commands/index.ts` が登録口)。提供する操作と
仕様は [docs/requirements.md](docs/requirements.md) にある(用語は [docs/glossary.md](docs/glossary.md))。

## Web UI

```sh
pnpm dev                                      # 開発サーバー
pnpm --filter @git-bulk-maestro/web build     # out/ に静的エクスポート
pnpm --filter @git-bulk-maestro/web start     # out/ を静的配信
```

サーバーを持たない静的サイト(Next.js Static Export)なので、`out/` を任意の静的ファイル
サーバーで配信すれば動く。ブラウザから GitHub / GitLab API を直接呼び出し、アクセストークンは
ブラウザの `localStorage` に保存する前提。

### チームで共有するとき

`out/` を社内の静的ホスティング(GitLab Pages・社内の Web サーバーなど)に置き、
**メンバーは各自の個人アクセストークンで接続する**([ADR-0004](docs/adr/0004-team-sharing-with-personal-tokens.md))。
サーバーも共有トークンも持たないので、操作はプラットフォーム上でそれぞれの名前で記録され、
権限もそれぞれのトークンの範囲に収まる。

- トークンはそのメンバーのブラウザにだけ保存される。共用端末では使い終わったら接続設定を消す
- 配信先は社内ネットワークか認証つきの場所にする(ページ自体は秘密を含まないが、用途を
  外部に晒さないため)
- 書き込みに要るスコープ: GitHub は `repo`(fine-grained PAT なら Contents の Read and write)、
  GitLab は `api`

## 開発

```sh
pnpm check      # lint + typecheck + test
pnpm lint       # biome check
pnpm format     # biome format --write
pnpm test       # vitest run(リポジトリ全体のテストを root でまとめて実行)
pnpm typecheck  # 各ワークスペースの tsc --noEmit
pnpm e2e        # Web をビルドし、偽プラットフォームに接続した実ブラウザの E2E を実行
pnpm shots      # Web をビルドし、全画面を packages/e2e/screenshots に撮影
pnpm build      # 各ワークスペースの build(実質 packages/web)
```

開発の進め方(タスク運用・規約)は [CLAUDE.md](CLAUDE.md) を参照。規約の理由と例外は
[docs/coding-standards.md](docs/coding-standards.md)、タスク運用のプロジェクト固有の値は
[docs/workflow.md](docs/workflow.md)。
