# Git Conductor

GitHub と GitLab 上の**複数リポジトリに対する操作を一括で実行する**、チームで共有して使うツール。
CLI(`gcon`)と、ブラウザだけで動く静的な Web UI の両方を提供し、両者は同一のコアロジック
(`packages/core`)を共有する。

何を作るかは [docs/requirements.md](docs/requirements.md)、用語は [docs/glossary.md](docs/glossary.md)、
構造と未決事項は [docs/architecture.md](docs/architecture.md) を参照。

## 何ができるか

Namespace を1つ選び、その中のリポジトリを対象に、次の操作を CLI と Web の両方で行える。
仕様と CLI・Web の対応は [docs/requirements.md](docs/requirements.md)「画面と CLI の対応」にある。

- 接続設定・接続テスト・Namespace の一覧と選択・対象リポジトリの選択
- ダッシュボード(デフォルトブランチ・最新タグ・未対応の変更リクエスト・直近の CI)
- 書き込み: タグ作成・ブランチ作成・変更リクエスト作成・CI 実行・デフォルトブランチ変更
- 読み取り: CI の状態の確認・差分レポート・ブランチ・タグ検索
- 実行履歴(Web)

## 構成

pnpm workspaces のモノレポ(`pnpm-workspace.yaml`)。

```
packages/
  core/           # プラットフォーム非依存のドメイン + GitHub/GitLab アダプタ・一括実行エンジン
  cli/            # commander ベースの CLI(core に依存)
  web/            # Next.js Static Export の Web UI(core に依存)
  fake-platform/  # GitHub / GitLab の REST API を模したローカルのサーバー(デモとテスト用)
  e2e/            # 偽プラットフォームに接続した実ブラウザの E2E と画面の撮影
```

## セットアップ

Node と pnpm の版は `mise.toml` で固定している(Node 26.10.0、pnpm 12.6.0)。
[mise](https://mise.jdx.dev/) を入れて、次の2つを実行する。

```sh
mise install    # Node と pnpm を用意する
mise run setup  # pnpm install
```

mise を使わない場合は、Node 26 と pnpm 12 系(`package.json` の `packageManager` で固定)を用意して `pnpm install` を実行する。

接続は、種別・ホスト URL・アクセストークンの3つで決まる。CLI は `~/.config/gcon/config.json`
(`{ "platform": "github" | "gitlab", "host": "https://...", "token": "..." }`)か、環境変数
`GCON_PLATFORM`・`GCON_HOST`・`GCON_TOKEN`(設定ファイルより優先)で渡す。Web は接続設定の画面で入れ、
アクセストークンはブラウザの `localStorage` に保存する。CLI と Web は設定を共有しない。

## デモ(偽プラットフォーム)

実プラットフォームも実トークンも使わずに、全操作を試せる。偽プラットフォームの接続先・
アクセストークン・種データ・制御用の口は
[packages/fake-platform/README.md](packages/fake-platform/README.md) にある。

1. 偽プラットフォームを起動する(別のターミナルで動かしたままにする。既定のポートは 4010)。

   ```sh
   pnpm fake
   ```

2. CLI で操作する。接続先は `http://127.0.0.1:4010/github`(GitLab は `/gitlab`)、アクセストークンは
   `gcon-fake-token`。

   ```sh
   export GCON_PLATFORM=github GCON_HOST=http://127.0.0.1:4010/github GCON_TOKEN=gcon-fake-token
   pnpm gcon connection test
   pnpm gcon namespace list
   pnpm gcon repo list --namespace acme-platform
   pnpm gcon tag create --namespace acme-platform --ref main --pattern 'v{next-patch}' --dry-run
   ```

3. Web で操作する。開発サーバーを起動し、`http://localhost:3000` の接続設定の画面に、種別
   (GitHub)・ホスト(`http://127.0.0.1:4010/github`)・アクセストークン(`gcon-fake-token`)を入れる。
   そのあと Namespace(`acme-platform`)を選ぶと、ダッシュボードと各操作の画面を試せる。

   ```sh
   pnpm dev
   ```

偽プラットフォームの状態を種データへ戻すには `curl -X POST http://127.0.0.1:4010/_control/reset`。

## CLI

リポジトリの中では、ビルドなしで `pnpm gcon <引数>` として実行できる(`tsx` でソースを直接実行する)。

```sh
pnpm gcon --help
```

リポジトリの外へ持ち出すときは、Node だけで動く1ファイルを作り、`node` で実行する
(`core` と SDK を含めて束ねるので、`node_modules` は要らない)。

```sh
pnpm --filter @git-conductor/cli build   # packages/cli/dist/gcon.mjs ができる
node packages/cli/dist/gcon.mjs --help
```

`pnpm gcon` は、実行前に `$ pnpm ...` の行を標準エラーへ出す。`gcon` の終了コードが 0 以外のときは、
`[ELIFECYCLE] Command failed with exit code <終了コード>.` の行を標準出力へ出す。どちらも pnpm の出力で、
`gcon` の出力ではない。`--json` の出力をパイプするときは `pnpm --silent gcon <引数>` とする(2つの行が出ず、
終了コードはそのまま返る)。ビルドした `gcon.mjs` は、どちらの行も出さない。

### コマンド

各コマンドの例は `--help` と [docs/requirements.md](docs/requirements.md) の各節の「CLI」にある。

| コマンド                 | 種別     | 内容                                                         |
| ------------------------ | -------- | ------------------------------------------------------------ |
| `gcon connection test`    | 読み取り | 現在の接続でユーザー名などを確かめる                         |
| `gcon namespace list`     | 読み取り | 選べる Namespace の一覧(パスは `--namespace` に渡せる)       |
| `gcon repo list`          | 読み取り | ダッシュボードと同じ列のリポジトリ一覧                       |
| `gcon tag create`         | 書き込み | 軽量タグを一括作成する                                       |
| `gcon branch create`      | 書き込み | ブランチを一括作成する                                       |
| `gcon cr create`          | 書き込み | プルリクエスト・マージリクエストを一括作成する               |
| `gcon ci run`             | 書き込み | CI を一括実行する                                            |
| `gcon ci status`          | 読み取り | リポジトリごとの直近の CI の状態を出す                       |
| `gcon default-branch set` | 書き込み | デフォルトブランチを一括変更する(危険操作)                   |
| `gcon diff`               | 読み取り | 2つの ref の間のコミットをリポジトリごとに一覧する           |
| `gcon ref search`         | 読み取り | ブランチとタグを横断して検索する                             |

### 共通のオプション

| オプション                  | 内容                                                                     |
| --------------------------- | ------------------------------------------------------------------------ |
| `--namespace <name>`        | 対象の Namespace(`gcon namespace list` のパス)。リポジトリを対象にするコマンドで要る |
| `--repos <names>`           | 対象リポジトリをカンマ区切りで絞り込む。省略すると Namespace の全リポジトリ |
| `--dry-run`                 | 書き込みをせず、実行内容(プレビュー)だけを表示する                     |
| `--concurrency <count>`     | 同時実行数(1 以上の整数)                                               |
| `--json`                    | 人間向けの表ではなく JSON で出力する(読み取りと書き込みのコマンドが持つ) |
| `--yes`                     | 確認を省く。`default-branch set` で、`--dry-run` でない実行に要る        |

`--namespace`・`--repos`・`--dry-run`・`--concurrency` は、サブコマンドの前に書く
(例: `gcon --namespace acme-platform repo list`)か、後ろに書いても同じに働く。
サブコマンドの `--help`(例: `gcon tag create --help`)にも、これらが「Global Options」として出る。

### 終了コード

| 終了コード | 意味                                                         |
| ---------- | ------------------------------------------------------------ |
| 0          | 成功(対象が0件の場合を含む)                                |
| 1          | 実行できなかった(入力の誤り・接続の失敗・`--yes` の不足)   |
| 2          | 実行したが、1件以上のリポジトリで失敗した                    |

境界の扱いは [docs/requirements.md](docs/requirements.md)「CLI の終了コード」にある。

## Web UI

```sh
pnpm dev                                      # 開発サーバー(http://localhost:3000)
pnpm --filter @git-conductor/web build     # out/ に静的エクスポート
pnpm --filter @git-conductor/web start     # out/ を静的配信
```

サーバーを持たない静的サイト(Next.js Static Export)なので、`out/` を任意の静的ファイル
サーバーで配信すれば動く。ブラウザから GitHub / GitLab API を直接呼び出す。

| 画面                   | ルート             |
| ---------------------- | ------------------ |
| ダッシュボード         | `/`                |
| ブランチ作成           | `/branch`          |
| タグ作成               | `/tag`             |
| 変更リクエスト作成     | `/change-request`  |
| デフォルトブランチ変更 | `/default-branch`  |
| CI 実行(状態の確認を含む) | `/ci`           |
| 差分レポート           | `/diff`            |
| ブランチ・タグ検索     | `/search`          |
| 実行履歴               | `/history`         |
| 接続設定               | `/connection`      |

### チームで共有するとき

`out/` を社内の静的ホスティング(GitLab Pages・社内の Web サーバーなど)に置き、
**メンバーは各自の個人アクセストークンで接続する**([ADR-0004](docs/adr/0004-team-sharing-with-personal-tokens.md))。
サーバーも共有トークンも持たないので、操作はプラットフォーム上でそれぞれの名前で記録され、
権限もそれぞれのトークンの範囲に収まる。

- トークンはそのメンバーのブラウザにだけ保存される。共用端末では使い終わったら接続設定を消す
- 配信先は社内ネットワークか認証つきの場所にする(ページ自体は秘密を含まないが、用途を
  外部に晒さないため)
- 読み取りだけなら、リポジトリを読めるスコープで足りる。書き込み(タグ・ブランチ・変更リクエストの
  作成、CI 実行、デフォルトブランチの変更)に要るスコープ: GitHub は `repo` と `read:org`
  (classic トークン。fine-grained トークンなら Contents・Pull requests・Actions・Administration の
  Read and write と Metadata の Read-only)、GitLab は `api`(読み取りだけなら `read_api`)。
  必要スコープの厳密な検証はしないので、足りないときは実行時の失敗理由に出る

## 開発

```sh
pnpm check      # lint + typecheck + test
pnpm lint       # biome check
pnpm format     # biome format --write
pnpm test       # vitest run(リポジトリ全体のテストを root でまとめて実行)
pnpm typecheck  # 各ワークスペースの tsc --noEmit
pnpm e2e        # Web をビルドし、偽プラットフォームに接続した実ブラウザの E2E を実行
pnpm shots      # Web をビルドし、全画面を packages/e2e/screenshots に撮影
pnpm fake       # 偽プラットフォームを起動する(既定のポートは 4010)
pnpm gcon        # CLI をビルドなしで実行する(pnpm gcon <引数>)
pnpm build      # 各ワークスペースの build(Web の out/ と CLI の packages/cli/dist/)
```

開発の進め方(タスク運用・規約)は [CLAUDE.md](CLAUDE.md) を参照。規約の理由と例外は
[docs/coding-standards.md](docs/coding-standards.md)、タスク運用のプロジェクト固有の値は
[docs/workflow.md](docs/workflow.md)。
