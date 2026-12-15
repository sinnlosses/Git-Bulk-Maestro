# アーキテクチャ

確定している構造を書く。何を作るかは [requirements.md](requirements.md) が持つ。

## 全体像

```
                 ┌─────────────┐
  gcon (CLI) ──▶ │             │ ───▶ GitHub REST API
                 │    core     │
  Web UI    ───▶ │             │ ───▶ GitLab REST API
                 └─────────────┘
```

- `core` はプラットフォーム非依存のドメイン(`RepositoryRef`・`BulkReport`)と、一括実行の
  エンジン(`runBulk`)を持つ
- GitHub / GitLab の差分は `core/src/platform/` のアダプタに閉じ込める
- `cli` と `web` は `core` の上に薄く乗る。**操作のロジックを両者に重複して書かない**
- `fake-platform` は両プラットフォームの REST API を模したローカルのサーバーで、契約テストと
  デモと E2E の接続先になる(下の「偽プラットフォーム」)
- `e2e` は Static Export の成果物と偽プラットフォームを起動し、実ブラウザで画面を検証する
  (下の「E2E」)

## 決まっていること

| 項目             | 決定                                                                                                                                                                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| モノレポ         | pnpm workspaces(`pnpm-workspace.yaml`、`packages/*`)                                                                                                                                                                                           |
| pnpm             | 12 系(`packageManager: "pnpm@12.6.0"` で固定)                                                                                                                                                                                                  |
| 言語             | TypeScript(`strict` + `noUncheckedIndexedAccess` + `noImplicitReturns`)                                                                                                                                                                        |
| Lint / Format    | biome(推奨プリセットのみ。独自ルールは追加しない)                                                                                                                                                                                              |
| CLI              | commander、`bin` は `gcon`。`pnpm --filter @git-conductor/cli build` が `packages/cli/dist/gcon.mjs` に Node だけで動く1ファイルを作る(esbuild で `core` と SDK を束ねる)。開発中はルートの `pnpm gcon <引数>` が `tsx` でソースを直接実行する |
| Web              | Next.js App Router + Static Export(`output: "export"`)                                                                                                                                                                                         |
| Web のスタイル   | shadcn/ui(Radix UI + Tailwind CSS v4)。配色は `app/globals.css` の CSS 変数で持ち、`html[data-theme]` でダーク/ライトを切り替える                                                                                                              |
| テスト           | vitest。root にだけ置き、`pnpm test` で全パッケージ分を走らせる                                                                                                                                                                                |
| E2E              | Playwright(`@playwright/test` を `1.65.2` に固定)。`packages/e2e` に置き、root の `pnpm e2e` で走らせる。`pnpm check` には含めない                                                                                                             |
| トークン         | CLI は環境変数、Web は `localStorage`(サーバーを持たないため)                                                                                                                                                                                  |
| チーム共有       | 静的サイトを社内で配信し、各自のトークンで使う([ADR-0004](adr/0004-team-sharing-with-personal-tokens.md))                                                                                                                                      |
| API クライアント | `@octokit/rest` / `@gitbeaker/rest`([ADR-0003](adr/0003-official-sdks-for-platform-api.md))                                                                                                                                                    |
| 状態管理         | Web の横断の状態は zustand、取得の状態は `@tanstack/react-query`([ADR-0005](adr/0005-libraries-from-tsukumo.md))                                                                                                                               |
| 入力の検査       | 外から入る値は zod で1回 parse する([ADR-0005](adr/0005-libraries-from-tsukumo.md))                                                                                                                                                            |

## Web のコンポーネント規約

1ディレクトリ1コンポーネント。状態を持つ Container と見た目だけの Presentational を分け、
ロジックは同階層の `hooks/` に出す。

```
components/layouts/AppHeader/
├── AppHeader.tsx                 # Container(hooks を呼び、Presentational に渡す)
├── PresentationalAppHeader.tsx   # 見た目のみ。props で受けたものだけを描く
├── hooks/useAppHeader.ts         # 状態・導出ロジック
├── components/…                  # このコンポーネント専用の子
└── index.ts                      # 公開するものだけ re-export
```

- 画面単位のコンポーネントは `components/pages/<Name>/` に置き、`app/*/page.tsx` は
  それを1行で描くだけにする(ルーティングと画面実装を分ける)
- 見た目は Tailwind のクラスで書き、部品は `components/ui/` の shadcn/ui を使う。
  `components/ui/` には使う部品だけを置く。shadcn の CLI(`components.json` の設定)で足したら、
  使わない export を削る。上の「1ディレクトリ1コンポーネント」の例外とする
- 複数の画面が同じ形で使う見た目の部品(見出し・前提条件の案内・前回の実行)は
  `components/layouts/` に置く。リポジトリごとの結果の表は `PreviousRunResultTable` が持ち、
  「前回の実行」と実行履歴の画面が共有する
- 状態のピルは `StatusPill` に色の種類と語を渡して描く(形と色の対応は `StatusPill` だけが持つ)。
  ピルと理由の文を並べる枠は同じディレクトリの `StatusWithNote`。状態ごとの部品(`RowStatus` など)は
  「状態 → 色の種類」の表だけを持つ
- プラットフォーム上のページへのリンクは `ExternalLink` を使う。`target="_blank"` を手書きすると
  `lib/externalLinks.test.ts` が失敗する
- 横断的な関心事は `features/<name>/`(例: `features/theme`)、純粋なユーティリティと
  定数は `lib/`、共有型は `types/`

## ナビゲーションの追加手順

サイドバーとコマンドパレットは同じ定義(`lib/navGroups.ts`)を読む。画面を増やすときは
**`app/<route>/page.tsx` と `NAV_GROUPS` の項目を同時に足す**。片方だけ足すと、リンク先が
存在しない項目がサイドバーとパレットの両方に出る。

## 偽プラットフォーム

`packages/fake-platform`(`@git-conductor/fake-platform`、`private`)は、GitHub 互換と GitLab
互換の REST API を模したローカルのサーバー。実プラットフォームと実トークンを使わずに、書き込みを
伴う操作をアダプタ・CLI・Web の通しで確かめるために置く。種データの一覧・接続先・制御用の口は
[packages/fake-platform/README.md](../packages/fake-platform/README.md) が持つ。

```
  契約テスト ─▶ createPlatformAdapter ─▶ Octokit   ─HTTP─▶ /github ─┐
  gcon / Web  ─▶ (core)                ─▶ Gitbeaker ─HTTP─▶ /gitlab ─┴─▶ メモリ上のモデル
```

### 位置づけ

- HTTP は `node:http` だけで書き、入力の検査に zod、並べ替えに remeda を使う([ADR-0005](adr/0005-libraries-from-tsukumo.md))。状態はメモリに持つ。1つのモデル(Namespace・
  リポジトリ・ブランチ・タグ・コミット・変更リクエスト)を、GitHub 互換の面(`/github`)と GitLab
  互換の面(`/gitlab`)が共有する。同じポートの接頭辞で分けるので、`PlatformEndpoint.baseUrl` に
  `http://127.0.0.1:<port>/github` か `/gitlab` を入れるだけで、CLI からもブラウザからも接続できる
- **`core` は偽プラットフォームに依存しない**(`dependencies` にも `devDependencies` にも書かない)。
  向きは逆で、`fake-platform` が `devDependencies` に `@git-conductor/core` を持ち、契約テスト
  (`src/contract.test.ts`)だけがそれを読む。サーバーの実装は `core` の型も関数も使わない
- 契約テストは SDK を `vi.mock` せず、空きポートで起動した偽プラットフォームに
  `createPlatformAdapter` を接続し、同じシナリオを両プラットフォームで走らせて中立の型の結果が
  一致することを確かめる。失敗は分類(`ConnectionError` の種別か、アダプタが組み立てる理由の文の
  頭)の一致までを求め、プラットフォームの文言を含む後半は比べない。SDK をモックする各アダプタの
  単体テストは、プラットフォームの応答の細かな揺れ(欄の欠け・旧称の欄)を確かめる役で残す
- デモはルートの `pnpm fake` で起動する(既定のポートは 4010、`FAKE_PLATFORM_PORT` で変える)。
  接続に使う `GCON_PLATFORM`・`GCON_HOST`・`GCON_TOKEN` の値を標準出力に出す

### 応答の形の根拠

`core` の実装と型を写さない(写すと、確かめる対象で確かめることになる)。応答の欄は次から拾う。

| 面          | 根拠                                                                                                                                                                                                     |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub 互換 | `@octokit/openapi-types` の `components["schemas"]`(`private-user`・`organization-simple`・`minimal-repository`・`pull-request-simple`・`tag`・`commit-comparison`・`branch-with-protection`・`git-ref`) |
| GitLab 互換 | `@gitbeaker/core` の型定義(`UserSchema`・`PersonalAccessTokenSchema`・`CondensedNamespaceSchema`・`SimpleProjectSchema`・`MergeRequestSchema`・`TagSchema`・`RepositoryCompareSchema`・`BranchSchema`)   |

ステータスコードとヘッダは、アダプタが分岐に使うものを再現する: 誤ったトークンの 401、権限の
不足の 403、無いブランチ・リポジトリの 404、GitHub の重複の 422(`Reference already exists`)、
GitLab の重複の 400(`Branch already exists`・`Tag <名前> already exists`)、GitHub の
`X-OAuth-Scopes`・`GitHub-Authentication-Token-Expiration`、ページングの `Link`(GitLab は
`X-Total`・`X-Next-Page` なども)。ブラウザから呼べるよう、`Origin` に CORS のヘッダを返し、
`OPTIONS` のプリフライトにはトークンを求めずに応える。

レートリミットの応答は、制御用の口の `POST /_control/rate-limit` で切り替え、トークンを確かめた
あとのすべてのリクエストに返す。GitHub 互換の面は 403 に `x-ratelimit-remaining: 0` と
`x-ratelimit-reset`、GitLab 互換の面は 429 に `Retry-After: 60` と本文 `Retry later` を付ける。
根拠は GitHub の
`https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api`(403 か 429 で
`x-ratelimit-remaining` が `0`。文面の例は無いので、偽の `message` は判定に使えない値にしてある)、
GitLab の `https://docs.gitlab.com/administration/settings/user_and_ip_rate_limits/`(429 と
`Retry later`)。GitLab の SDK の既定の requester は 429 を `Retry-After` の秒数だけ待って最大10回
再試行するため、`core` の GitLab のアダプタ(`packages/core/src/gitlab/requester.ts`)は独自の
requester で 429 を再試行せず、応答つきの `GitbeakerRequestError` として即座に返す(`rateLimited`
と分類する)。偽の GitLab 互換の面は実際の値に近い `Retry-After: 60` を返し、契約テストが数秒以内に
`rateLimited` になることを確かめる。

### 再現しない範囲

- 履歴はリポジトリごとに既定ブランチの1本の直線だけで、マージコミットや分岐した履歴は無い。
  ほかのブランチとタグはその直線の上のコミットを指す
- 注釈付きタグ・保護ブランチ・リリース・ファイルの中身と差分(compare の `files`・`diffs` は空)
- 権限はリポジトリ単位の「書き込めない」だけで、ロール・スコープごとの細かな可否は無い。トークンは
  固定の1つで、スコープは GitHub が `repo, read:org`、GitLab が `api` を返す
- レートリミットは、切り替えで返す応答だけを再現する(件数を数える制限は再現しない)。`ETag` による
  条件付きリクエスト・GraphQL・Webhook
- サブグループ(入れ子の Namespace)と、Organization・グループの表示名(path と同じ値を返す)
- 検索やフィルタのクエリの多く。一覧は `page`・`per_page` と、プルリクエストとマージリクエストの
  `state`、`/user/repos` の `type=owner` だけを解釈する

### エンドポイントを足す手順

1. 足す操作がモデルの変更を伴うなら、`src/state.ts` に操作の関数を足す(両方の面が共有する)。
   初期状態に要る欄は `src/seed.ts` の schema(`repositorySeedSchema` など。型はそこから導く)に足し、`buildRepository()` で
   組み立て、README の種データの一覧を合わせる
2. SDK のメソッドが送るパスとパラメータを `node_modules` の SDK で確かめる(Octokit は
   `@octokit/plugin-rest-endpoint-methods` の `endpoints.js`、Gitbeaker は `@gitbeaker/core` の
   `dist/index.mjs`)。GitHub 互換は `src/github.ts` の `ROUTES`、GitLab 互換は `src/gitlab.ts`
   の `ROUTES` に、`URLPattern` の書き方(`/branches/:branch+`)の経路を1行足し、応答の欄を上の
   根拠の型から拾う。リポジトリ・プロジェクトの下の経路は `repositoryRoute()`・`projectRoute()` で
   足すと、無いときの 404 を共通で返す
3. `src/contract.test.ts` に、アダプタのメソッドを呼ぶシナリオを `runOnEach()` と `sameOnAll()`
   で足す。失敗の経路も同じ形で分類を比べる。`adapterFor()` は呼ばれたメソッドを記録するので、
   足したメソッドをどのシナリオも呼ばないと、ファイルの最後の網羅の検査が失敗する
4. ブラウザから送るヘッダや読ませる応答ヘッダが増えたら、`src/http.ts` の `ALLOWED_HEADERS`・
   `EXPOSED_HEADERS` に足す

## E2E

`packages/e2e`(`@git-conductor/e2e`、`private`)は、配布する形(`packages/web/out`)の Web を
偽プラットフォームに接続し、実ブラウザで画面を通して確かめる。

### 起動するもの

`pnpm e2e` は Web のビルド(`pnpm --filter @git-conductor/web build`)に続けて Playwright を
実行する。Playwright の `webServer` が次の2つを起動する。

| 起動するもの                     | ポート | 備考                                                  |
| -------------------------------- | ------ | ----------------------------------------------------- |
| 静的配信(`src/static-server.ts`) | 4020   | `packages/web/out` を配信する。ビルドが無いと終了する |
| 偽プラットフォーム               | 4021   | 起動完了は `/_control/repositories` で判定する        |

開発サーバーの 3000 と、デモ用の偽プラットフォームの 4010 とは重ならない。どちらも
`reuseExistingServer: false` で、起動元が不明なサーバーには接続しない。
2つとも pnpm を介さず、`packages/e2e` の `node_modules/.bin/tsx` で直接起動する。pnpm 12 の
`pnpm exec`・`pnpm --filter` で起動すると、テストの終了後もサーバーが残り、`pnpm e2e` が戻らない。

project は `github` と `gitlab` で、同じシナリオを接続先を替えて実行する。2つの project が
同一の偽プラットフォームの状態を共有するので `workers: 1` で直列に走らせる。各テストの前に
制御用の口(`/_control/reset`)で偽プラットフォームをリセットし、ブラウザの保存領域は
テストごとに新規のコンテキストで空にする。

`e2e` は `core` と `fake-platform` に `devDependencies` で依存し、ほかのパッケージからは依存されない。

### ブラウザ

`@playwright/test` は `1.65.2` に固定する。この版は `chromium_headless_shell-1255` と `ffmpeg-1013` を
使い、手元のキャッシュ(`~/Library/Caches/ms-playwright`)にあるのでダウンロードは要らない。
キャッシュにあるのはヘッドレス用だけなので、ヘッドレスでだけ実行する。
`pnpm exec playwright install` は実行しない。版を更新するときは、新しい版の `playwright-core` の
`browsers.json` が指す revision と、キャッシュにあるディレクトリが合うかを先に確かめる。

### シナリオの足し方

- `tests/<画面>.spec.ts` に置く。`src/fixtures.ts` の `test` を使い、接続済みの状態から始める
  ときは `test.use({ connected: true })`、接続設定の画面から始めるときは既定の `false` のままにする
- 接続先ごとに違う値(表示名・スコープ・失敗の理由)は `src/targets.ts` の `TARGETS` に足す。
  「GitHub のときだけ」の分岐をシナリオに書かない
- 複数のシナリオが使う画面操作は `src/steps.ts` に置く
- ナビのすべての項目の画面は、シナリオか `src/steps.ts` に `goto("<href>")` を持つ。
  足し忘れは `packages/web/lib/navGroups.test.ts` が `href` を挙げて失敗する
- 要素は役割と表示名(`getByRole`・`getByLabel`)で特定する。待機は固定の秒数ではなく、
  `expect` の再試行で表示の変化を待つ
- 偽プラットフォームの状態は `adapterFor(target)` のアダプタで照会する
- Web のソースを変更したあとは、ビルドを含む root の `pnpm e2e` で実行する(`out/` が古いと
  修正前の画面を確かめることになる)
- `pnpm test` は `vitest.config.ts` の `exclude` で `packages/e2e` を対象外にしている

### 撮影の入口

`pnpm shots` は Web をビルドし、全画面を撮る。画面の一覧は `shots/screens.spec.ts` の `SCREENS`
(ダッシュボード・ダッシュボードの最新タグの取得中と取得失敗・ダッシュボードの選択・選択のパネル・選択のパネルの Namespace 切り替え・
選択の変更後のタグ作成とブランチ作成・タグ作成・ブランチ作成・変更リクエスト作成のプレビューと
実行後・デフォルトブランチ変更のプレビューと確認のダイアログ(入力前・一致後)と実行後・
CI 実行のプレビューと実行後(GitHub・GitLab)・差分レポートの結果と行を開いた状態と最新タグを文字列で絞った結果・
ブランチ・タグ検索の結果と上限に達した結果・接続設定・実行履歴の0件・一覧・行を開いた状態)で、配色(ライト・ダーク)とサイズ
(1440×900・390×844)の組み合わせごとに撮る(37場面・148枚。`SCREENS.length` × 4)。保存先は追跡しない
`packages/e2e/screenshots/<画面>-<配色>-<幅>x<高さ>.png`。ビューポートの高さを内容の高さまで
広げてから撮るので、固定表示の実行バーが行に重ならない。

画面を足すときは `SCREENS` に名前・パス・撮影前の準備を足す。ナビのすべての項目の `href` が
`path` に載っていることは `packages/web/lib/navGroups.test.ts` が確かめる。撮影は目視用で、画素の比較はしない。

## 一括操作の追加手順

一括操作は、`core` の定義 → アダプタ → 偽プラットフォーム → CLI → Web → E2E → 文書の順に足す。
CLI と Web は `core` の型(種別・1件の入力・アダプタのメソッド)を使うので、`core` を先に足す。
書き込み操作は手順1で操作名を足した時点から手順7でナビの項目を足すまで `lib/navGroups.test.ts` が
失敗するので、`pnpm check` は最後まで足してから通す。
各手順の「漏れたとき」は、その手順を飛ばしたときに失敗する箇所。機械で検出せず
レビューで見るものは、すべて「検出なし(書き方の規則。…)」と書く。書き方の規則は、判定を `core` に置く・
ページのフックで `useBulkRead()` を使う・用語集に載せる・登録関数で `--yes` を渡す、など
機械に載せていない決まりごと。

### 書き込み操作

1. **種別**: `packages/core/src/domain/writeOperation.ts` の `WriteOperationTypes` に、種別のキーと
   1件の入力(`input`)・作成物(`artifact`)の型を足す。同じファイルに1件の実行
   (`performCreateTag()` と同じ形の `perform<操作>()`)を足し、`performWriteItem()` と
   `describeWriteArtifact()` の `switch` に `case` を、`WRITE_OPERATION_LABELS` に操作名を、
   `WRITE_OPERATION_DONE_LABELS` に成功した行の状態の語(「作成済み」「変更済み」など)を足す。
   Web の行は `mergeRowRunStatuses()` がこの語を種別から引いて `RowRunStatus` に持たせるので、
   ページのフックとページの部品には語も操作の種別での分岐も書かない。
   作成物の表示は保存済みの履歴と同じ名前とリンクの組(`WriteArtifactSummary`)に落とす。
   確認の要否は `WRITE_OPERATION_CONFIRMATIONS` に、要らない操作も `undefined` と書いて決める
   (危険操作の足し方は下の「危険操作を足すとき」)
   - 漏れたとき: `performWriteItem()`・`describeWriteArtifact()` が型エラー(TS2366。`default` が
     無いため)、戻り値の型が `undefined` を含む `describeWriteChange()` も型エラー(TS7030。
     `noImplicitReturns` が有効なため)、`WRITE_OPERATION_LABELS`・`WRITE_OPERATION_DONE_LABELS`・
     `WRITE_OPERATION_CONFIRMATIONS` が型エラー(TS2741。すべての種別をキーに持つため)
2. **判定の規則と表示語**: プレビューの1行の型と計算(`computeBranchPreviewRow()` と同じ形)、
   事前チェックの結果の型・判定・対象にするか・短い文(`describeBranchPrecheck()` と同じ形。
   `switch` に `default` を置かない)を `packages/core/src/domain/` に置き、`src/index.ts` から
   export する
   - 漏れたとき: 検出なし(書き方の規則。CLI と Web が同じ判定を別々に書けてしまう。レビューで見る)
3. **アダプタのメソッド**: `packages/core/src/platform/adapter.ts` の `PlatformAdapter` にメソッドを
   足し、1件の実行が使うメソッドを `WriteAdapter` の `Pick` に足す。失敗の理由は、
   `packages/core/src/github/errors.ts`・`gitlab/errors.ts` の `toGithubCreateError()`・
   `toGitlabCreateError()` と同じ形で、応答のステータスと本文から分類(権限・同名・拒否)だけを決め、
   文面は `platform/write-failure.ts` の `writeFailureError()` に対象の名前と動作を渡して作る。
   プラットフォームごとのファイルに文面を直接書かない。拒否の原因が利用者の対処できる既知のもの
   (CI の実行の「手動での開始を許可していない」「CI の設定が無い」など)なら、`write-failure.ts` の
   `RejectionCause` に原因を足し、`REJECTION_CAUSE_REASONS` に中立の日本語を決める(表のキーが
   すべての原因なので、決め忘れると型エラーになる)。プラットフォームごとのファイルは、その操作だけに
   当たる分類の関数(`toGithubCiStartError()` など)で、応答のステータスと本文から原因だけを決める。
   当たらない拒否は原文を括弧に入れる。プラットフォームで入力の要否が違う操作は、
   `platform/labels.ts` に種別から答える関数(`ciWorkflowRequirement()` など)を足して `core` が
   差を公開し、CLI と Web はその値で入力欄と検証を切り替える(種別の分岐を書かない)。CLI は
   `loadConnection().endpoint.kind`、Web は `connection.kind` をその関数へ渡す。
   SDK のクライアントは `github/client.ts` の `githubClient()`・`gitlab/client.ts` の
   `gitlabClient()` で作り、`new Octokit()`・`new Gitlab()` を直接書かない(GitHub 側は SDK の
   リクエストのログを利用者へ出さないため、ここで止めている)。リポジトリごとに回す処理は
   `runBulk()` か `forEachConcurrently()`(`utils/concurrency.ts`)を使い、並行実行を手書きしない
   - 漏れたとき: `PlatformAdapter` にメソッドを足すと、GitHub と GitLab の実装の片方でも欠けた側が
     型エラー(TS2741)になる(`createPlatformAdapter()` の戻り値の型が `PlatformAdapter` のため)
4. **偽プラットフォームと契約テスト**: 「偽プラットフォーム」の「エンドポイントを足す手順」に従う
   - 漏れたとき: 契約テストのシナリオを足していれば `src/contract.test.ts` が失敗する。シナリオ
     自体の足し忘れは、ファイルの最後の「アダプタのメソッドの網羅」が、どのシナリオからも呼ばれて
     いないメソッドの名前を挙げて失敗する(メソッドの一覧は `createPlatformAdapter()` の戻り値から取る)
5. **CLI のコマンド**: `packages/cli/src/commands/<コマンド名>.ts` を足し、オプションの解釈と
   `BulkWriteDefinition`(プレビューの1行・対象の判定・1件の実行・表の列・`--json` の形)だけを書いて
   `runBulkWrite()` に渡す。action は `commandAction()` で包む。`commands/index.ts` の
   `registrars` に登録関数を足す。リポジトリのデフォルトブランチが要る操作は、`previewRow` の
   第3引数で受ける(`RepositoryRef` は持たない)。空の値と `--concurrency` の検証は
   `createProgram()`(`packages/cli/src/program.ts`)の `preAction` フックが全コマンドに掛けるので、
   コマンドのファイルには書かない
   接続と Namespace のような、リポジトリ単位でない読み取りだけの単発のコマンド(`connection test`・
   `namespace list`)はこの手順の対象外で、`commands/<コマンド名>.ts` と `registrars` への登録だけ要る
   - 漏れたとき: `BulkWriteDefinition` の欄が欠けると型エラー(TS2741)。action が終了コードを
     返さないと `commandAction()` の呼び出しが型エラー。`registrars` への登録漏れと、ファイル名と
     コマンド名の不一致は `commands/index.test.ts` が失敗する
6. **Web の画面**: `packages/web/components/pages/<Name>/` を「Web のコンポーネント規約」に従って
   置く。ページのフックには入力欄の状態と、`useWriteOperation()`(`features/writeOperation`)に渡す
   種別と `itemsOf`(プレビューから実行の対象と1件の入力を組み立てる)だけを書く。プレビューは
   `buildPreview()` に、入力の控え(`snapshot`)と1行の計算(`readRow`)を渡して作る。
   デフォルトブランチが要る操作は、`readRow` の第3引数で受ける
   - 漏れたとき: `itemsOf` が返す1件の入力の形が種別と食い違うと型エラー
7. **ルートとナビ**: 「ナビゲーションの追加手順」に従い、`app/<route>/page.tsx` と `NAV_GROUPS` の
   項目を足す。項目は「一括操作」の群に置き、項目名を `WRITE_OPERATION_LABELS` の操作名と同じにする
   (進行状況がこの一致で操作の画面を見分ける)。プラットフォームの語を表示に出す操作は、項目名を
   操作名のまま置き、`platformLabel` を持たせて表示側(サイドバー・コマンドパレット・ヘッダー・
   画面の見出し)だけが `displayNavLabel()` で差し替える
   - 漏れたとき: `lib/navGroups.test.ts` が失敗する(リンク先の画面が無い・画面がナビに無い・
     操作名が「一括操作」の項目名に無い・操作名が重なる)
8. **E2E と撮影**: 「シナリオの足し方」に従って `packages/e2e/tests/<画面>.spec.ts` を足し、
   「撮影の入口」に従って `SCREENS` に画面を足す
   - 漏れたとき: `lib/navGroups.test.ts` が、シナリオの移動(`goto("<href>")`)か `SCREENS` の場面
     (`path: "<href>"`)が無いナビの項目の `href` を挙げて失敗する
9. **文書**: `docs/requirements.md`「画面と CLI の対応」の状態の欄を更新し、新しい語と識別子を
   `docs/glossary.md` に載せる
   - 漏れたとき: 対応表は `lib/navGroups.test.ts` が、Web の欄がその `href` だけの行が無い・
     状態が「実装済み」でないナビの項目の `href` を挙げて失敗する。用語集の足し忘れは
     検出なし(書き方の規則。レビューで見る)

#### 危険操作を足すとき

実行の前に確認を求める操作(`docs/glossary.md`「危険操作」)は、上の手順に次を足す。確認の要否は
操作の定義(`core`)だけが持ち、CLI の `runBulkWrite()` と Web の `beginRun()` がそれを引くので、
コマンドのファイルとページのフックに操作の種別での分岐を書かない。

- **定義(手順1)**: `WRITE_OPERATION_CONFIRMATIONS` の種別に、タイプ入力の操作名(`phrase`)と影響を
  伝える1文(`caution`)を書く。ダイアログに出す変更の内容(`現在 → 新しい値`)は、同じファイルの
  `describeWriteChange()` の `switch` に `case` を足して返す
  - 漏れたとき: 種別の足し忘れは `WRITE_OPERATION_CONFIRMATIONS` が型エラー(TS2741)、
    `describeWriteChange()` が型エラー(TS7030)。確認を `undefined` にしたままにすると、確認なしで実行できる(検出なし(書き方の規則。レビューで見る))
- **CLI(手順5)**: `BulkWriteDefinition` の `kind` に種別を渡す。`runBulkWrite()` が、定義のある
  種別で `--yes` が無ければプレビューだけを出して実行せず、標準エラーに `--yes` が要ることを
  伝えて終了コード 1 で返る。`--dry-run` は確認の前に返るので `--yes` なしで使える。コマンドに
  `--yes` のオプションを足し、`BulkWriteParams.yes` に渡す
  - 漏れたとき: `kind` の欠けは型エラー(TS2741)。登録関数で `--yes` を `yes` に渡し忘れると、
    常に実行されない(検出なし(書き方の規則。`pnpm fake` に対して `--yes` 付きで打って確かめる))
- **Web(手順6)**: 確認は `features/execution` の store `useExecution`(`useExecution.ts`)の `beginRun()` が1か所で
  挟む。実行の開始(`startWriteRun()`)と失敗分のみの再実行(`retryFailed()`)は同じ `beginRun()` を
  通るので、どちらも同じ確認になる。確認の待ちに入ると `confirmation-required` が返り、
  `AppLayout` に常駐する `ConfirmationDialog` が開く。確認の内容の組み立てと入力の一致の判定は
  `features/execution/confirmation.ts`(純粋な関数)にある。ページには確認の処理を書かない
  - 漏れたとき: `StartWriteRunResult` に結果を足すと、`describeWriteRunRejection()` と、結果を
    受ける側(`useWriteOperation()`・`useExecutionProgress()`)が型エラーまたは分岐の抜けになる

### 読み取り操作

読み取り操作は同時実行の制限も履歴も持たない(`docs/requirements.md`「実行の共通仕様」)ので、
書き込み操作の手順1(種別)と、Web の `useWriteOperation()` は使わない。

1. **判定の規則と表示語**: 1リポジトリぶんの読み取りの結果の型と計算、状態の短い文を
   `packages/core/src/domain/` に置き、`src/index.ts` から export する
   - 漏れたとき: 検出なし(書き方の規則。レビューで見る)
2. **アダプタのメソッド**: 書き込み操作の手順3と同じ。`PlatformAdapter` に足す
   - 漏れたとき: `PlatformAdapter` に足すと、GitHub と GitLab の実装の片方でも欠けた側が型エラー(TS2741)
3. **偽プラットフォームと契約テスト**: 書き込み操作の手順4と同じ。アダプタが呼ぶ SDK の経路を
   偽プラットフォームが持たないと、契約テストは 404 の `ConnectionError` で失敗する(一覧の取得
   だけでなく、リンクの導出に引くリポジトリ・プロジェクトの取得も含む)。ページをまたぐ一覧は
   `paginate()` で返す。件数の多い場面の種データは、既存のリポジトリに足す(リポジトリを増やすと
   ダッシュボードなどの件数の期待値が動く)。上限に達した場合は、制御用の口でリポジトリを足して確かめる
4. **CLI のコマンド**: `packages/cli/src/commands/<コマンド名>.ts` を足す。対象は
   `selectTargetRepositories()`(`packages/cli/src/repositories.ts`)で決め、リポジトリごとの読み取りは
   `runBulk()` で行い、終了コードは `exitCodeForFailures()`(`packages/cli/src/exitCode.ts`)で
   取得の失敗の件数から決める。入力の誤り(不正な正規表現など)は `UsageError` を投げて
   終了コード 1 にする。空の値と `--concurrency` の検証は `createProgram()` の `preAction` フックが
   全コマンドに掛けるので、コマンドのファイルには書かない。`registrars` に登録関数を足す。
   リポジトリ単位でない単発のコマンド(`connection test`・`namespace list`)はこの手順の対象外で、
   `commands/<コマンド名>.ts` と `registrars` への登録だけ要る
   - 漏れたとき: action が終了コードを返さないと型エラー。登録漏れは `commands/index.test.ts` が失敗する
5. **Web の画面**: ページのフックで `useBulkRead()`(`features/bulkRead`)を呼び、`start()` に
   入力の控えと1行の計算を渡す。古い応答の無視と、接続・Namespace の変更での破棄は `useBulkRead()` が
   持つので、ページのフックには書かない。対象は選択したリポジトリ(`features/repositorySelection`)
   だけで、プレビューを作った後に選択が変わったかの判定(`selection.change`)も `useBulkRead()` が
   持つ。`useBulkRead()` は選択の変更で結果を捨てず `change` を返すだけなので、結果を持ち越さない
   画面(差分レポートなど)は、`change` の有無を依存に持つ `useEffect` で `discard()` を呼ぶ。入力の
   変更も、入力欄の setter から `discard()` を呼んで捨てる。リポジトリの一覧は `useRepositorySelection()` の `useQuery` が接続と Namespace の path を
   key に取得して全画面で共有するので、ページのフックで取得しない。状態の表示は、「状態 → 色の種類」の表を持つ
   部品を `components/layouts/` に置いて `StatusPill` で描く(色と形を部品に写さない)。
   プラットフォーム上のページへのリンクは `ExternalLink` で描く(`target="_blank"` を手書きしない)
   - 漏れたとき: 検出なし(書き方の規則。レビューで見る)
6. **ルートとナビ**: 「ナビゲーションの追加手順」に従う
   - 漏れたとき: `lib/navGroups.test.ts` が失敗する(リンク先の画面が無い・画面がナビに無い)
7. **E2E と撮影**・**文書**: 書き込み操作の手順8・9と同じ
   - 漏れたとき: 書き込み操作の手順8・9と同じ

## 決まった要件

提供する一括操作の仕様と完成の定義は [requirements.md](requirements.md) にある(下敷きにした
デザインの仮モデルの読み取り結果は [design-mock.md](design-mock.md))。要点:

| 項目                 | 決定                                                                                                                                                                                               |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 対応プラットフォーム | GitHub / GitLab の両方を中立語で抽象化(MR↔PR、パイプライン↔Actions)                                                                                                                                |
| 有効な接続           | 常に1つ。1回の実行がプラットフォームをまたがない([ADR-0001](adr/0001-single-active-connection.md))                                                                                                 |
| 想定規模             | 10〜20 リポジトリ。ページングは作らない([ADR-0002](adr/0002-small-scale-first.md))。取得結果は画面の移動のあいだだけメモリに保持する([ADR-0006](adr/0006-keep-query-results-during-navigation.md)) |
| 対象リポジトリの指定 | Namespace を1つ選び、その中のリポジトリをチェックで選ぶ。選択は Namespace ごとにブラウザに記憶し、名前を付けた保存(セット)も定義ファイルも持たない                                                 |
| CLI                  | Web と同じ操作を名詞→動詞で提供(`gcon tag create` など)                                                                                                                                            |
| 最初に通す縦1本      | 接続設定 → Namespace の選択 → ダッシュボード → タグ作成(続けてブランチ作成)                                                                                                                        |
| 作らないもの         | helm 連携、セット、プリセット保存、ブラウザの保存領域に置くキャッシュ([ADR-0006](adr/0006-keep-query-results-during-navigation.md))、無限スクロール、リトライ、差分レポートの PDF 出力             |
| 差分レポートの出力   | 表・Markdown・CSV(PDF は作らない)                                                                                                                                                                  |
| ブランチ・タグ検索   | 部分一致と JavaScript の正規表現。照合はプラットフォームの検索 API に頼らずツールの中で行う                                                                                                        |
| Web のルート         | [requirements.md](requirements.md)「画面と CLI の対応」の表が持つ                                                                                                                                  |
