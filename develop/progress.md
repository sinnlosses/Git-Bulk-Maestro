# 進捗

## 完了したこと

### 2026-09-13 プロジェクトのガワを作成

`directory.txt` のディレクトリ構造を下敷きに、モノレポのガワを作成した(タスク運用の
開始前の作業なのでタスクIDは振っていない)。

- ルート: `package.json`・`pnpm-workspace.yaml`(pnpm workspaces)・`biome.json`
  (推奨プリセットのみ)・`tsconfig.base.json`・`CLAUDE.md`・`README.md`・
  `docs/architecture.md`
- `packages/core`: `RepositoryRef` などのドメイン型と一括実行エンジン `runBulk`、
  プラットフォームアダプタの境界(`src/platform/`)
- `packages/cli`: commander ベースの `gbm`。サブコマンドの登録口は空
- `packages/web`: Next.js Static Export。ヘッダー/サイドバー/コマンドパレット/テーマ
  切り替えまでの骨組み
- 検証: `pnpm check`(lint + typecheck + test)と `pnpm build`(Next.js の静的エクスポート)

### 2026-09-13 要件定義(縦1本ぶん)

デザインの仮モデル `docs/Git-Bulk-Maestro.html` を展開して読み取り、ユーザーへの聞き取りを
6ラウンド行って要件を確定した(タスク運用の開始前の作業なのでタスクIDは振っていない)。

- `docs/glossary.md`: 用語の正典(プラットフォーム / 接続 / Namespace / ChangeRequest / CiRun ほか)
- `docs/requirements.md`: 前提と範囲、画面と CLI の対応、接続設定・Namespace 選択・
  ダッシュボード・タグ作成・実行の共通仕様
- `docs/adr/0001-single-active-connection.md`: 有効な接続は常に1つ
- `docs/adr/0002-small-scale-first.md`: 想定10〜20リポジトリ。キャッシュ・ページング・
  セットを作らない
- `docs/design-mock.md`: 仮モデルの展開手順と読み取り結果、確定要件とのズレ
- 検証: `pnpm check`(lint + typecheck + test 3件)

### 2026-09-13 PlatformAdapter とドメイン型の定義(T-001)

`packages/core/src/` を `platform/`(アダプタの抽象と表示語)・`domain/`(プラットフォーム非依存の型)・
`utils/`(汎用。`bulk.ts` を移動)に再編し、`PlatformAdapter` を**関数テーブル型**で定義した
(`helm-yadokari` の `src/lib/platform/adapter.ts` に倣った形)。あわせて用語を
**Forge → Platform に統一**し、`RepositoryRef` からプラットフォームの種別を外した。
検証: `pnpm check`(lint + typecheck + test 3件)

### 2026-09-13 プラットフォーム API クライアントの選定(T-002)

`@octokit/rest` と `@gitbeaker/rest` を `packages/core` の依存にした(参考実装の helm-yadokari と
同じバージョン)。クライアント JS が +335KB になること、`skipLibCheck: true` が前提になることを
実測して [ADR-0003](../docs/adr/0003-official-sdks-for-platform-api.md) に記録し、
`docs/architecture.md`・`docs/requirements.md` の未決からこの項目を外した。
検証: `pnpm check`(lint + typecheck + test 3件)、`pnpm --filter @git-bulk-maestro/web build`

### 2026-09-13 接続テストの実装(T-003)

`packages/core/src/github/connection.ts` と `gitlab/connection.ts` に接続テストを実装した。
ユーザー名の取得をもって成功とし、スコープと有効期限は取得できたときだけ埋める
(GitHub の fine-grained PAT・GitLab の一部のトークン種別では取得できない)。失敗は
`platform/errors.ts` の `ConnectionError` に `kind`(`unauthorized` / `unreachable` / `unknown`)を
載せて投げる。検証: `pnpm check`(テストファイル3・テスト9件)

### 2026-09-13 CLI の接続設定の解決(T-004)

`--targets` を外して `--namespace` / `--repos` に差し替え、`packages/cli/src/connection.ts` で
接続を解決するようにした。設定ファイル(`XDG_CONFIG_HOME` 準拠、既定 `~/.config/gbm/config.json`)を
読み、環境変数 `GBM_PLATFORM` / `GBM_HOST` / `GBM_TOKEN` が上書きする。ファイル読み込みと
環境変数の参照は引数で差し替えられる形にして、テストが実ファイル・実 `process.env` に触らない。
検証: `pnpm check`(テストファイル4・テスト16件)と `--help` の実出力

### 2026-09-13 Namespace 一覧の取得(T-006)

`packages/core/src/github/namespaces.ts` と `gitlab/namespaces.ts` を追加した。GitHub は
所属 Organization に加えて**自分のユーザーを先頭**に置き、GitLab は `Namespaces.all()`
(`GET /namespaces`)1回でグループと個人 namespace を賄う(サブグループの再帰呼び出しはしない)。
失敗分類は `github/errors.ts`・`gitlab/errors.ts` に切り出して `connection.ts` と共用にした。
検証: `pnpm check`(テストファイル6・テスト24件)

### 2026-09-13 リポジトリ一覧の取得(T-008)

`packages/core/src/github/repositories.ts` と `gitlab/repositories.ts` を追加した。Namespace 内の
一覧を1回取得し(デフォルトブランチはこの応答に含まれる)、リポジトリごとに変更リクエストの一覧を
1回取り、**下書きを除いて**数える(N リポジトリで 1+N リクエスト)。戻り値は
`BulkReport<RepositorySummary>` で、1件の失敗が他の行を落とさない。`PlatformAdapter` の
`listRepositories` の宣言もこの形に揃えた。
検証: `pnpm check`(テストファイル8・テスト32件)

### 2026-09-13 gbm repo list と関数テーブルの組み立て(T-009)

`gbm repo list`(ダッシュボード相当)を追加した。あわせて、呼び出し側にプラットフォームの分岐を
書かないために `packages/core/src/platform/create-adapter.ts` の `createPlatformAdapter()` を
新設した。`connection.endpoint.kind` の `switch` は `core` 内の1箇所だけで、戻り値は実装済みの
3メソッドに絞った `Pick<PlatformAdapter, ...>`。CLI は `adapter.listRepositories(namespace)` を
呼ぶだけになっている。検証: `pnpm check`(テストファイル9・テスト34件)と `--help` の実出力

### 2026-09-13 タグ名パターンの解決(T-011)

`packages/core/src/domain/pattern.ts` に `resolvePattern()` を純粋関数として実装した。現在時刻と
既存タグを引数で受けるので、一覧にプレビューを出した時点の日時を実行まで固定できる。semver は
数値で比較し(`v1.10.0` > `v1.2.3`)、プレリリースは採番の候補から外す。`{next-patch}` などは
`major.minor.patch` の完全形に展開する。解決できないときは例外ではなく `unresolved` に理由を
載せて返す。検証: `pnpm check`(テストファイル10・テスト47件)

### 2026-09-13 タグ作成と事前チェック(T-012)

`packages/core/src/domain/precheck.ts` に `evaluateTagPrecheck()` を、`github/tags.ts` と
`gitlab/tags.ts` にタグ一覧・差分判定・**軽量タグの作成**を実装した。事前チェックは追加の
リクエストなしで分かる3種(自動採番できない / 同名タグ / 差分なし)だけを返し、タグ保護と
書き込み権限は含めない(`clear` が実行成功を保証しないことをコメントに明記)。
`createPlatformAdapter()` の `Pick` も3メソッド増えた。
検証: `pnpm check`(テストファイル13・テスト64件)

なお受け入れ時に `hasCommitsSince` の比較対象を**デフォルトブランチから対象ブランチに**直した。
`PlatformAdapter` の宣言が `ref` を受け取らない形だったのが原因で、宣言・実装・配線・テストを
まとめて修正した(リクエストも1リポジトリ2回から1回に減った)。

### 2026-09-13 gbm tag create(T-013)

`gbm tag create --ref <branch> --pattern 'v{next-patch}'` を追加し、縦1本の CLI 側が通った。
`--dry-run` は事前チェックまでで書き込みを一切しない(テストで固定)。現在時刻はコマンド内で1回
だけ作って全リポジトリで共用するので、プレビューと実行で日時が揺れない。表と Namespace の解決は
`packages/cli/src/table.ts`・`namespace.ts` に切り出して `repo list` と共用にした。
検証: `pnpm check`(テストファイル14・テスト74件)と `--help` の実出力

### 2026-09-14 Web の接続設定画面(T-005)

`packages/web/features/connection/`(Provider + hook)と `components/pages/ConnectionPage/` を追加し、
`/connection` を静的ページとして出せるようにした。`localStorage` はキー `gbm:connection` に
`{kind,host,token}` の JSON 1つで持ち、読み書きとも `try/catch` で囲んで壊れた値は「未設定」に倒す。
`useAppHeader` の接続状態も複数形から単数に直し(ADR-0001)、実際の保存値を読むようにした。
検証: `pnpm check`(テスト74件)と `pnpm --filter @git-bulk-maestro/web build`

受け入れ時に、プラットフォームごとに違う中身(ホストの例・必要スコープ)を `core` の
`hostExample()` / `requiredScopes()` に移し、種別の検証を `core` の `isPlatformKind()` に
一本化した(CLI と Web に二重にあり、配列で持っていたため種別を増やしても型エラーにならなかった)。

### 2026-09-14 Web の Namespace 選択(T-007)

`packages/web/features/namespace/` に選択状態の Provider を置き、`AppHeader` に
`components/NamespaceSelect/`(既存の `CommandPalette` と同じ構成)を追加した。`localStorage` には
`gbm:namespace` に `{path}` だけを保存し、`label` と `kind` は毎回の取得
結果から引き直す(古いラベルを表示しないため)。接続未設定 / 取得中 / 取得失敗 / 一覧が空 /
選択可能の5状態を出し分ける。検証: `pnpm check`(テスト74件)と `pnpm --filter web build`

### 2026-09-14 Web のダッシュボード画面(T-010)

`components/pages/DashboardPage/` を作り、`app/page.tsx`(`/`)をこれに差し替えた。ガワの
`HomePage` は役目を終えたので削除。一覧は3列(リポジトリ / デフォルトブランチ / 未対応の変更
リクエスト)で、列見出しの語は `changeRequestLabel(kind)` から引く。`BulkReport` の失敗行も
理由つきで表示し、成功/失敗件数を出す(`gbm repo list` と同じ意味づけ)。キャッシュも無限
スクロールも作っていない。検証: `pnpm check`(テスト74件)と `pnpm --filter web build`

### 2026-09-14 Web のタグ作成画面(T-014)

`components/pages/TagCreatePage/` と `/tag` を追加した(`NAV_GROUPS` も同時)。パターンモードと
個別入力モードは単一の state で排他にし、個別入力は画面を離れるまで保持、パターンは
`localStorage` に記憶する(プリセット保存は作らない)。日時は「プレビューを作成」した時点で1回
だけ作り、**作り直すまで同じ値を使う**ので、表示したタグ名と実際に作られる名前がずれない。
書き込みはこのタスクでは行わない(`createTag` の呼び出しは0件)。
検証: `pnpm check`(テスト74件)と `pnpm --filter web build`

受け入れ時に、作成対象の判定と事前チェックの文面が CLI と Web に二重にあったので、`core` の
`isTagCreationTarget()` / `describeTagPrecheck()` に一本化した。

### 2026-09-14 Web の実行基盤(T-015)

`packages/web/features/execution/` に書き込み実行の状態を置き、`ExecutionProgress` を `AppLayout` に
常駐させた(画面遷移しても進捗が消えない)。**書き込みはアプリ全体で同時に1つ**で、`ExecutionState` は
走っている実行を1つしか持てない形にし、鍵は `ref` で同期的に押さえている(`useState` の値は再描画まで
古いので、同時に2回開始すると両方が「走っていない」を見てしまう)。開始できないときは
`StartWriteRunResult` で理由を返し、画面がその文を出す。失敗分のみの再実行は保持した解決済みの
タグ名をそのまま使い、名前を作り直さない。検証: `pnpm check`(テスト74件)と `pnpm --filter web build`

### 2026-09-14 Web の実行履歴(T-016)

`features/execution/history.ts`(React も DOM も import しない純粋モジュール)に履歴レコードの形と
**直近30日の判定**を置き、`historyStorage.ts` が `localStorage`(キー `gbm:write-run-history`)との
やりとりを担う。判定は**読み出しのたび**に行って古いものを落として書き戻す(書き込み時だけだと
長く開かない端末に古い記録が残り続ける)。境界(ちょうど30日)は保持側に倒した。履歴に
アクセストークンは入れない。タグ作成画面に「前回の実行」と JSON 書き出しを置いた。
検証: `pnpm check`(テストファイル15・**テスト85件**。履歴の11件が新規)と `pnpm --filter web build`

**これで `develop/tasks.json` のタスクは全件完了**(縦1本: 接続設定 → Namespace の選択 →
ダッシュボード → タグ作成 → 実行 → 履歴 が CLI と Web の両方で通る)。

## 次にやること

**`develop/tasks.json` は全件 `done`。** 次に何をするかは未タスク化で、下の「未解決」から選ぶか、
`develop/direction.md` に指示を書いて `/plan-tasks` でタスク化する。

手を動かす前に確認したいこと:

- **実機での確認がまだ**。CLI も Web も、実際の GitHub / GitLab に向けて動かしていない
  (テストはすべて SDK をモックしている)。`pnpm dev` で画面を見て、`gbm repo list` を実トークンで
  叩くのが次の自然な一歩
- 後続の一括操作(ブランチ作成・変更リクエスト作成・CI 実行・差分レポート・ブランチ/タグ検索・
  デフォルトブランチ変更)は、要件では範囲外のまま。`docs/requirements.md`「画面と CLI の対応」に
  一覧がある

## 未解決

- **`runBulk()` が操作に `RepositoryRef` しか渡さない。** 1件ごとの入力(タグ名など)を渡す口が
  無いため、CLI と Web が同じ `repositoryPath` キーの `Map` を作って引き直している。
  `runBulk` に入力つきの変種があれば両方から消せる
- **実行を途中で止める口が無い**(`AbortSignal` 等)。離脱時は「中断される」と伝えるだけにしている
- **タグ作成のために `listRepositories()` を使うと、変更リクエストの件数取得(`1+N` リクエスト)が
  無駄に付いてくる。** リポジトリ参照だけを返す軽い取得手段が欲しい
- **対象ブランチの存在を読み取り専用で確認する手段が無い。** 今は `hasCommitsSince()` の失敗を
  ブランチ不在とみなす発見的な判定で、既存タグが1つも無いリポジトリでは判定できない
- **Web のテスト方針が未決**(`docs/coding-standards.md`「まだ決めていないこと」)。`packages/web` に
  DOM のテスト環境が無く、画面のテストを1件も書いていない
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
