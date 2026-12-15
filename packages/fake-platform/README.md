# 偽プラットフォーム(`@git-conductor/fake-platform`)

GitHub 互換と GitLab 互換の REST API を、1つのメモリ上のモデルの上に模したローカルのサーバー。
実プラットフォームと実トークンを使わずに、アダプタ・CLI・Web を通しで動かすために使う。
位置づけ・応答の形の根拠・再現しない範囲・エンドポイントを足す手順は
[docs/architecture.md](../../docs/architecture.md)「偽プラットフォーム」が持つ。

## 起動

```sh
pnpm fake   # ルートで。既定のポートは 4010(FAKE_PLATFORM_PORT で変える)
```

標準出力に出た値を環境変数に入れると、CLI がそのまま接続できる。

```sh
GCON_PLATFORM=github GCON_HOST=http://127.0.0.1:4010/github GCON_TOKEN=gcon-fake-token \
  pnpm --filter @git-conductor/cli dev repo list --namespace acme-platform
```

テストからは `startFakePlatform()` で空きポートに起動し、`baseUrlOf("github")`・
`baseUrlOf("gitlab")` を `PlatformEndpoint.baseUrl` に、`token` をアクセストークンに使う。

## 接続先

1つのポートに、面ごとの接頭辞で並べる。ブラウザと CLI のどちらからも同じ値で接続できる。

| 面          | 接続先(`PlatformEndpoint.baseUrl`) | SDK が付け足すパス                     |
| ----------- | ---------------------------------- | -------------------------------------- |
| GitHub 互換 | `http://127.0.0.1:<port>/github`   | `/user`・`/orgs/<org>/repos` など      |
| GitLab 互換 | `http://127.0.0.1:<port>/gitlab`   | `/api/v4/user` など(`host` として渡す) |

アクセストークンは `gcon-fake-token` の1つだけを受け付け、ほかは 401 を返す。GitHub 互換の面は
`Authorization: token <値>`(または `bearer`)、GitLab 互換の面は `PRIVATE-TOKEN`(または
`Authorization: Bearer`)から読む。

`Origin` を付けたリクエストにはそのオリジンを許す CORS のヘッダを返し、`OPTIONS` のプリフライトには
トークンを求めずに 204 を返す。

## 制御用の口

テストとデモから状態を変える口。プラットフォームの API と紛れないよう `/_control` の下に置き、
トークンを求めない。

| メソッドとパス                                 | 働き                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /_control/reset`                         | 起動時の種データの状態へ戻す(204)                                                                                                                                                                                                                                                                                     |
| `GET /_control/repositories?namespace=`        | リポジトリの一覧(`namespace` を省くと全 Namespace)                                                                                                                                                                                                                                                                    |
| `GET /_control/ci-runs?namespace=&repository=` | リポジトリの CiRun の一覧(古い順。開始時に渡された CiInput を `inputs` に持つ)                                                                                                                                                                                                                                        |
| `POST /_control/rate-limit`                    | 本文 `{ "limited": true }` で、トークンを確かめたあとの全リクエストにレートリミットの応答を返す(GitHub 互換は 403 と `x-ratelimit-remaining: 0`、GitLab 互換は 429 と `Retry-After: 60`。`core` の GitLab のアダプタは待たずに `rateLimited` を返す)。`{ "limited": false }` と `reset` で戻る(204。本文が違えば 400) |
| `POST /_control/repositories`                  | 本文 `{ namespace, repository: RepositorySeed }` で既存の Namespace にリポジトリを足す(201。本文の形が違えば 400、Namespace が無ければ 404、同名があれば 409、種データが履歴を外れれば 422)                                                                                                                           |

## 種データ

宣言は `src/seed.ts` の `DEFAULT_SEED`。履歴は既定ブランチの1本の直線で、ほかのブランチとタグは
その直線の何件目のコミットを指すかで書く。変更リクエストの数は「オープンかつ下書きでない」件数。

接続したユーザーは `demo-user`(表示名 `Demo User`)。Organization(グループ)の表示名は path と
同じ値にしている(GitHub の organization-simple が表示名を持たないので、両方の面で同じ Namespace の
一覧になるようにする)。

### `acme-platform`(GitHub では Organization、GitLab ではグループ)

| リポジトリ            | 既定ブランチ | タグ(最新)                   | 最新タグ以降のコミット | 変更リクエスト | 特徴                                                                                                                                                                                                                                                         |
| --------------------- | ------------ | ---------------------------- | ---------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `billing-api`         | `main`       | `v1.0.0`・`v1.1.0`           | あり                   | 3              | オープンが下書き1件を含めて4件。クローズ・マージ済みも持つ                                                                                                                                                                                                   |
| `auth-service`        | `main`       | `v2.2.0`・`v2.3.0`           | 無い                   | 1              | 最新タグが既定ブランチの先頭を指す                                                                                                                                                                                                                           |
| `web-console`         | `main`       | `v0.9.0`・`v1.0.0`           | あり                   | 0              | オープンは下書きの1件だけ。ブランチ `release/2026-08`(`main` より先)から `main` への変更リクエストが既にある                                                                                                                                                 |
| `notification-worker` | `main`       | `v1.2.0`                     | あり                   | 2              |                                                                                                                                                                                                                                                              |
| `search-indexer`      | `main`       | `v0.3.1`                     | あり                   | 0              |                                                                                                                                                                                                                                                              |
| `payment-gateway`     | `main`       | `v3.0.0`                     | あり                   | 5              | 書き込み(タグ・ブランチ・変更リクエストの作成とデフォルトブランチの変更と CI の開始)が権限の不足で失敗する。ブランチ `release/2026-08` が `main` より先にある                                                                                                |
| `inventory-api`       | `main`       | 無い                         | -                      | 0              | タグが1つも無い                                                                                                                                                                                                                                              |
| `report-batch`        | `main`       | `nightly-20260601`・`stable` | あり                   | 1              | semver として解釈できないタグしか無い                                                                                                                                                                                                                        |
| `admin-portal`        | `main`       | `v1.4.0`                     | あり                   | 0              | ブランチ `release/2026-07` が既にある(`main` に取り込み済みで差分がない)。ブランチ `release/2026-08` は `main` より先にあり、変更リクエストはまだ無い。`bulk/001`〜`bulk/101` の101件のブランチも持ち、ブランチが100件を超える(ページをまたぐ取得の確かめ用) |
| `mobile-bff`          | `develop`    | `v0.8.0`                     | あり                   | 4              | 既定ブランチが `develop` で、`main` も持つ(`develop` より遅れている)。下書き1件                                                                                                                                                                              |
| `legacy-importer`     | `master`     | `v1.0.0`                     | あり                   | 0              | 既定ブランチが `master` で、`main` を持たない                                                                                                                                                                                                                |
| `feature-flags`       | `main`       | `v1.0.0`・`v1.1.0-rc.1`      | あり                   | 2              | 最新のタグがプレリリース                                                                                                                                                                                                                                     |

CI 実行の確かめ用に、次のリポジトリが宣言を足している(欄は `workflows`・`ciRuns`・`ciDispatchDisabled`)。
GitHub の面だけがワークフロー(`workflows`)を読み、GitLab の面は読まない。ブランチ `main` の直近の
CiRun と、`ci.yml` を持つリポジトリは次のとおり。ほかのリポジトリは CiRun もワークフローも持たない。
開始した CiRun は待機中になり、直後の取得で直近として読める。

| リポジトリ            | `ci.yml` | 直近の CiRun(`main`) | 特徴                                                             |
| --------------------- | -------- | -------------------- | ---------------------------------------------------------------- |
| `billing-api`         | あり     | 成功                 | その前は失敗                                                     |
| `auth-service`        | あり     | 失敗                 | その前は成功                                                     |
| `notification-worker` | あり     | 実行中               | その前は成功                                                     |
| `search-indexer`      | あり     | 無い                 |                                                                  |
| `payment-gateway`     | あり     | 成功                 | 書き込み権限が無いので開始が権限の不足で失敗する                 |
| `inventory-api`       | あり     | 無い                 | 手動での開始を許さない(`ciDispatchDisabled`)ので開始が拒否される |

### `acme-labs`(切り替えの確かめ用)

| リポジトリ     | 既定ブランチ | タグ     | 変更リクエスト |
| -------------- | ------------ | -------- | -------------- |
| `prototype-ui` | `main`       | `v0.1.0` | 0              |
| `ml-sandbox`   | `main`       | 無い     | 0              |
| `edge-proxy`   | `main`       | `v0.2.0` | 1              |

### `demo-user`(接続したユーザー自身の Namespace)

| リポジトリ   | 既定ブランチ | タグ     | 変更リクエスト |
| ------------ | ------------ | -------- | -------------- |
| `dotfiles`   | `main`       | `v0.1.0` | 0              |
| `playground` | `main`       | 無い     | 0              |
