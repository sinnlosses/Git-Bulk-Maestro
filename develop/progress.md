# 進捗

## 完了したこと

### 2026-12-09 ブランチ作成とチーム共有の前提

`gbm branch create` と Web の `/branch` を追加した。`core` に `findBranch()` / `createBranch()`
(GitHub は元ブランチの SHA から `refs/heads/*` を作り、GitLab は Branches API)と、
`resolveBranchPattern()` / `evaluateBranchPrecheck()` / `computeBranchPreviewRow()` を置き、
CLI と Web は同じ手順で事前チェックを組み立てる。実行はタグ作成と同じ実行基盤に
`create-branch` の入力として乗るので、同時に1つ・失敗分のみの再実行・30日の履歴がそのまま効く。
チームでの共有は静的サイト + 各自のトークンに決め、ADR-0004 に残した。
`--repos` の絞り込みは `packages/cli/src/repositories.ts` に出して tag / branch で共有した。
検証: `pnpm check`(19ファイル・115件)と `pnpm --filter @git-bulk-maestro/web build`。
**目視はこの環境にブラウザと実リポジトリが無く未実施**。

### 2026-09-15 パターンの分解を core から出す(T-021)

`packages/core/src/domain/pattern.ts` に `parsePattern()` を置き、`packages/core/src/index.ts` から
`PatternToken` / `PatternParseResult` / `KNOWN_PLACEHOLDER_NAMES` とともに公開した。トークンの
`known` を core 側で確定させるので、呼び出し側は既知かどうかを名前の一覧と突き合わせ直さなくてよい。
非公開だった `extractPlaceholders()` は捨て、`resolvePattern()` も `parsePattern()` を通す
(分解の規則が1箇所になった)。未知のプレースホルダは分解ではエラーにせず `known: false` で表す。
検証: `pnpm check`(15ファイル・90件。`parsePattern` の新規5件を含む)

### 2026-09-14 Web のパレットと書体(T-020)

`packages/web/app/globals.css` のトークンを、承認済みモックの9値(地・窪み・罫・濃い罫・文字3段・
アクセント2段)の上に対応づけ直した。**既定のテーマは変えていない**(`:root` がダーク)。
`--card` はカードをやめた実態に合わせて `--sunken` に改名し、角丸と影を落とした(`--shadow` は削除)。
残る角丸はボタンと入力欄だけで、唯一の `box-shadow` はサイドバーの現在地を示す内側の罫。
アクセントは「操作できるもの」(ボタン・現在地・選択行・フォーカス)に許し、`--err` は新アクセントの
赤茶(色相 ≈10°)と見分けが付かないため紫寄り(≈311°)へ移した。書体は `next/font/google` の
Noto Sans JP で、ビルド時に 124 個の woff2 としてセルフホストされる(実行時に外部へ出ない)。

`--text-2`/`--text-muted`/`--text-dim` は同じ値に畳んだ。パレットの「文字(最弱)」`#83878a` は
地に対して 3.28:1 しかなく、この値が `.label`(フォームのラベル)と `.table th`(表の見出し)という
**読まれる文字**に使われていたため。文字の階層はサイズ・ウェイトが担う。

検証: `pnpm check`(15ファイル・85件)、`pnpm --filter @git-bulk-maestro/web build`、および
WCAG のコントラストを計算で検証(ライト/ダークとも基準割れ 0 件)。**目視はこの環境にブラウザが
無く未実施**で、`pnpm dev` での確認が残っている。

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

**読み取りのキャッシュ**(3件)と **Web の見た目の作り直し**(3件)。縦1本は全件 `done`。

見た目の作り直し(モックで方向は確定。`docs/history/direction.md` の 2026-09-14 に値がある):

- **T-020** `globals.css` のトークンを帳票のパレットに差し替え、Noto Sans JP を読み込む
  (`opus` / `loopable: N`)。`--accent` が25箇所、`--ok`/`--err` が計19箇所あり、
  「アクセントは書き込みが起きる行だけ」の規則との折り合いを決める必要がある
- **T-021** `core` にパターンの分解結果と使えるプレースホルダ名を返す口を足す
  (`sonnet` / `loopable: Y` / 依存なし)。`extractPlaceholders()` と `KNOWN_PLACEHOLDERS` が
  非公開で、画面がプレースホルダをチップに描けない
- **T-022** タグ作成画面を5列の帳票に組み直す(`sonnet` / `loopable: N` / 依存 T-020・T-021)

読み取りのキャッシュ:

- **T-017** キャッシュを入れるかと範囲を決め、ADR-0002 を更新する(`opus` / `loopable: N`)。
  `docs/adr/0002-small-scale-first.md` が「キャッシュは作らない」と決めているので、
  **覆すか限定するかをユーザーが決めるまで動かせない**
- **T-018** キャッシュ機構を作り、Namespace 一覧とリポジトリ一覧をそれ経由にする
  (`opus` / 依存 T-017)
- **T-019** 事前チェックの読み取りをキャッシュ経由にし、タグ作成の成功で無効化する
  (`sonnet` / 依存 T-018)

いま着手できるのは **T-017・T-020・T-021** の3件。このうち `/loop` で進むのは
**T-021 だけ**(残り2件はユーザーの判断が要る)。

手を動かす前に確認したいこと(据え置き):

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
