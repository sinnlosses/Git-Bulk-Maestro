# コーディング規約の詳細

`CLAUDE.md`「リポジトリ全体のコーディング規約」にルールの一覧がある。**ここにはその理由と
例外**、および**ツールの設定から機械的に決まっていて人が議論しないこと**を書く(ルール本体は
`CLAUDE.md` が正典で、二重に書かない)。

配置・分割・型の置き場所といった**構成**の規約(パッケージの依存の向き、Web のコンポーネント
規約、ナビゲーションの追加手順)は `docs/architecture.md` が正典。

まだ決めていない論点は末尾の「まだ決めていないこと」に置く。**現物のコードに実例が1つも無い
ものをルールとして書かない**(書いた時点では守られていないため、後から読む人が「守られていない
規約」を見つけて直すか無視するかの判断を毎回することになる)。

## このファイルの読み方

現時点は通読できる大きさだが、増えたら下の索引で節を1つ特定し、**その節だけ**を次の形で読む
(見出し名で切り出すので、行番号と違って編集で腐らない):

```bash
# `##` の節を丸ごと(配下の `###` も含めて)読む
sed -n '/^## コメント/,/^## /p' docs/coding-standards.md

# `###` の小節だけを読む
sed -n '/^### 読者で書き分ける/,/^#\{2,4\} /p' docs/coding-standards.md
```

### 節の索引

| 節                                                         | 中身                                                                 |
| ---------------------------------------------------------- | -------------------------------------------------------------------- |
| ## ツールが決めることは議論しない                          | biome に任せる範囲と、独自ルールを足さない理由                       |
| ## `core` はプラットフォーム非依存を保つ                   | 分岐を呼び出し側に出さない理由と、表示語の扱い                       |
| ## `core` は Node API も DOM API も使わない                | `lib` の設定で型から気づける仕組みと機械的な確認方法。下の小節を含む |
| ### `core` のテストで時間を待たない                        | `setTimeout` が型として無いので、待ちはマイクロタスクで作る          |
| ## インデックスアクセスの `undefined` を潰さない           | `noUncheckedIndexedAccess` を `!` や `as` で回避しない理由           |
| ## 型のエクスポートは値と分ける                            | `isolatedModules` と `export type`                                   |
| ## 一括操作の失敗は戻り値で持ち回る                        | 例外を投げない理由と、対象の範囲                                     |
| ## コメント                                                | コメント規約の全体。下の2小節を含む                                  |
| ### 読者で書き分ける                                       | `/** */` は呼ぶ人向け・`//` は実装を読む人向け                       |
| ### JSDocのブロックタグは使わない                          | `@param` 等を導入しない理由                                          |
| ## テスト                                                  | テスト規約の全体。下の2小節を含む                                    |
| ### 置き場所とテスト名                                     | 実装に隣接させる理由と、`it` の文を日本語で書くこと                  |
| ### 非公開関数は公開関数経由で検証する                     | テストのためだけの `export` をしない理由                             |
| ## 判定の規則と表示語は `core` に置く                      | 同じ規則が `cli` と `web` に二重にできるのを防ぐ。実例つき           |
| ## 外から入る値は zod で1回 parse する                     | `safeParse`・`z.infer`・失敗は戻り値で返す                           |
| ## remeda は読みやすくなるときだけ使う                     | 採る基準。行数の削減は理由にしない                                   |
| ## Web の横断の状態は zustand、取得の状態は TanStack Query | 使い分けと `QueryClient` の既定値                                    |
| ## 依存の置き場                                            | pnpm が hoist しないことと、`allowBuilds`                            |
| ## タスク番号を書かない                                    | `T-` 番号を書かない理由と、対象外(コミットメッセージ)                |
| ## まだ決めていないこと                                    | 実例が足りず保留にしている論点                                       |

## ツールが決めることは議論しない

書式(インデント・クォート・セミコロン・import の並び)は `biome.json` が決める。
`biome` が出す形が正しい形で、レビューで議論しない。

- **`pnpm format` は import の並びを直さない。** `organizeImports` は formatter ではなく assist
  なので、`pnpm format`(`biome format --write .`)では適用されず `pnpm lint` が指摘だけする。
  並びを直すのは `pnpm exec biome check --write .`

- **linter は推奨プリセットのみ**で、独自ルールを追加しない(`CLAUDE.md`)。ルールを足すと
  「なぜこのルールがあるか」を説明する責任がこのファイルに増え続けるため
- セミコロンは `asNeeded`(付けない)、クォートは `"`、import の並びは `organizeImports` が整える。
  いずれも `biome.json` に書いてあるので、ここには書かない(設定ファイルと二重になる)

## `core` はプラットフォーム非依存を保つ

GitHub と GitLab の差は `packages/core/src/platform/` のアダプタに閉じ込め、それ以外の `core` の
コードと `cli` / `web` からは `PlatformKind` と共通インターフェース越しにしか触らない
(`CLAUDE.md`)。

「GitHub のときだけ」の分岐を呼び出し側に書くと、プラットフォームを1つ足すたびに `cli` と `web` の
両方を直すことになり、`core` を共有している意味が無くなる。

- **UI に出す文字列だけはプラットフォームごとに違ってよい**(GitLab 接続時は「MR」、GitHub 接続時は
  「プルリクエスト」)。ただし呼び出し側で `if (platform === "gitlab")` と書くのではなく、
  `platformLabel()`(`packages/core/src/platform/labels.ts`)のようにプラットフォーム側から引く形にする
- `platformLabel()` が `switch` で全 `PlatformKind` を列挙して `default` を持たないのは意図的。
  プラットフォームを足したときに**型エラーで気づける**ようにするため

## `core` は Node API も DOM API も使わない

`packages/web` は Next.js Static Export(`output: "export"`)でサーバーを持たず、ブラウザから
直接 API を呼ぶ。そのため `core` はブラウザでも動く必要がある。`fs` / `path` / `process` を
`core` で直接使わず、ファイル読み書きや環境変数の参照は呼び出し側(`cli`)から注入する
(`CLAUDE.md`)。

**型の設定がこれを支えている。** `packages/core/tsconfig.json` は `tsconfig.base.json` の
`lib: ["ES2022"]` をそのまま使い、`DOM` も `@types/node` も足していない(`DOM` を足しているのは
`packages/web/tsconfig.json` だけ)。`localStorage` や `process` に触ると型エラーになるので、
レビューを待たずに `pnpm typecheck` で気づける。

機械的な確認:

```bash
grep -rnE "from \"(node:)?(fs|path|process|os|child_process)\"" packages/core/src
```

### `core` のテストで時間を待たない

`setTimeout` も型として無いため、並行性のテストで時間を使って待てない。
`packages/core/src/utils/bulk.test.ts` の「同時実行数が concurrency を超えない」は
`await Promise.resolve()` のマイクロタスクで待ちを作っている。

タイマーを使いたくなったら、まず `core` に置く処理として正しいかを問う(時間に依存する処理は
呼び出し側に注入させる)。

## インデックスアクセスの `undefined` を潰さない

`tsconfig.base.json` で `noUncheckedIndexedAccess` が有効なので、配列の要素は
`T | undefined` になる。これを非nullアサーション(`!`)や `as` で消さない。

`packages/core/src/utils/bulk.ts` の `worker()` は、この `undefined` を**ループの終端判定として
使っている**(`if (repository === undefined) return`)。潰すと終端が分からなくなるだけでなく、
範囲外アクセスが実行時まで見えなくなる。

`tsconfig.base.json` は `noImplicitReturns` も有効にしている。`switch` に `default` を置かない
書き方は、戻り値の型が `undefined` を含む関数(`describeWriteChange()`・
`connectionFailureGuidance()`)では `case` の足し忘れが型エラーにならず、`undefined` を暗黙に返す
だけになる。`noImplicitReturns` があると、この足し忘れが TS7030 で検出される。

## 型のエクスポートは値と分ける

`isolatedModules` が有効なので、型は `export type` / `import type` で明示する。
`packages/core/src/index.ts` が `export type { BulkOutcome, ... }` と `export { runBulk }` を
別の行にしているのがこの形。

## 一括操作の失敗は戻り値で持ち回る

`runBulk()`(`packages/core/src/utils/bulk.ts`)は操作が投げた例外を捕まえ、`BulkOutcome` の
`rejected` として記録して**残りの対象を続行する**。1件の失敗で全体を止めないのが一括操作の
前提であり、ここで例外を上げると「20件のうち3件目で落ちて、残り17件がどうなったか分からない」
状態になる。

- 失敗の理由は文字列(`reason`)に落とす。`reasonOf()` が `Error` 以外も `String()` で受けるのは、
  プラットフォームのクライアントが何を投げるかを `core` が前提にできないため
- **対象は「1リポジトリ分の操作」の失敗**。一括操作そのものを始められない前提の不備
  (接続が無い、対象が0件)をどう扱うかは未決(末尾を参照)

## コメント

**コードから読み取れないことだけ**を書く。型名・フィールド名・関数名の言い換え
(`BulkReport` に「一括操作の結果」など)は書かない。

`packages/core/src/utils/bulk.ts` の例:

- 良い: 「入力と同じ順。進捗の通知順(`onOutcome`)は完了順なので一致しない。」
  → コードを読んでも分からない**制約**を書いている
- 良い: 「1件の失敗で全体を止めないのが一括操作の前提なので、例外は投げずに…」
  → 今の形である**理由**を書いている

### 読者で書き分ける

`/** */` と `//` は**読者が違う**。

| 記法     | 読者                     | 書くこと                                 |
| -------- | ------------------------ | ---------------------------------------- |
| `/** */` | **その関数・型を呼ぶ人** | 中を開かずに正しく使うために要ることだけ |
| `//`     | **その実装を読む人**     | その行・そのブロックが今の形である理由   |

`/** 同時実行数。既定値 8。 */` は前者(呼ぶ人は既定値を知りたいが、`Math.max(1, ...)` で
下限を切っている実装の詳細は要らない)。`bulk.test.ts` の「待ちはマイクロタスクで作る」は後者。

### JSDocのブロックタグは使わない

`@param` / `@returns` / `@throws` を導入しない。このリポジトリのコメントは全編が日本語の散文で
書かれており、ブロックタグの使用は0件、ドキュメント生成器も使っていない。

## テスト

### 置き場所とテスト名

- テストは**実装と同じディレクトリに `<name>.test.ts` で隣接させる**
  (`packages/core/src/utils/bulk.test.ts`)。`test/` を別に作らないのは、`core` の `src/` と `web` の
  `app/` / `components/` で階層の形が違い、鏡像のディレクトリを維持するコストが合わないため
- root の `pnpm test`(vitest)がリポジトリ全体のテストを拾う。**各パッケージに `test`
  スクリプトを置かない**(`CLAUDE.md`)
- `describe` は対象の識別子、`it` は**日本語の文**で振る舞いを書く
  (「入力と同じ順で結果を返す」「1件失敗しても残りを続行し、理由を記録する」)
- E2E は隣接の例外で、`packages/e2e/tests/` に `<画面>.spec.ts` で置き、root の `pnpm e2e` が
  実行する。テスト名は同様に日本語の文で書く
- テスト用のデータを作るヘルパはそのテストファイル内に置く(`bulk.test.ts` の `repos()`)。
  複数のテストファイルで要るようになった時点で共有先を考える

### 非公開関数は公開関数経由で検証する

`reasonOf()` や `worker()` のような非公開関数は、`runBulk()` の振る舞いを通して検証する。
テストのために `export` すると「このファイルの公開インターフェース」がテストの都合で膨らむ。

## 判定の規則と表示語は `core` に置く

`cli` と `web` は同じ要件を実装するので、**判定の規則**(何を対象にするか、何を不正とみなすか)と
**表示語**(画面や出力に出す言葉)を各パッケージに書くと、同じものが2つでき、片方だけ直したときに
気づけない。`CLAUDE.md`「操作のロジックを両者に重複して書かない」の具体形。

実際に二重になっていて `core` に寄せたもの:

| 二重になっていたもの                        | `core` の置き場                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------ |
| semver として最大の(プレリリースでない)タグ | `domain/pattern.ts` の `latestReleaseTag()`                                    |
| 外から来た文字列が `PlatformKind` かの判定  | `platform/adapter.ts` の `isPlatformKind()`                                    |
| タグ作成の対象にするかの判定                | `domain/precheck.ts` の `isTagCreationTarget()`                                |
| 事前チェックの結果を表す短い文              | `domain/precheck.ts` の `describeTagPrecheck()`                                |
| ホスト URL の例・必要なトークンのスコープ   | `platform/labels.ts` の `hostExample()` / `requiredScopes()`                   |
| タグ作成のプレビューの1行の計算             | `domain/precheck.ts` の `computeTagPreviewRow()`                               |
| 書き込み操作の1件の実行と作成物の表示       | `domain/writeOperation.ts` の `performWriteItem()` / `describeWriteArtifact()` |
| 書き込み操作の操作名                        | `domain/writeOperation.ts` の `WRITE_OPERATION_LABELS`                         |
| 書き込みの失敗の理由の文面                  | `platform/write-failure.ts` の `writeFailureReason()` / `writeFailureError()`  |
| レートリミットの到達の理由の文面            | `platform/errors.ts` の `rateLimitedError()`                                   |

**表示の組み立ては呼び出し側の責務のまま**(テーブルを組む・要素を並べるのは `cli` / `web`)。
`core` に置くのは「何と呼ぶか」「どれを選ぶか」だけ。

`PlatformKind` は `platform/adapter.ts` の `platformKindSchema`(`z.enum`)から `z.infer` で導き、
種別の一覧はこの schema だけが持つ(`PLATFORM_KINDS` はそこから導き、web の選択肢と cli のメッセージもこれを使う)。種別を増やすと `Record<PlatformKind, …>` の表と `default` の
無い `switch` が型エラーで追随の漏れを知らせる。

## 一括操作を始められない前提の不備

接続が無い・Namespace が決まらないといった前提の不備は、1リポジトリ分の失敗(`runBulk()` の
`rejected`)とは分けて扱う。

- CLI は型付きの例外(`UsageError`・`ConnectionConfigError`・`ConnectionError`)で投げ、
  `packages/cli/src/exitCode.ts` の `exitCodeOf()` が1箇所で受けて、理由を標準エラーに出し終了コード 1 にする。
  `process.exit()` を各所で呼ばない(テストがプロセスを終了させずに終了コードを確かめるため)
- 対象が0件は不備ではなく成功として扱う(CLI は終了コード 0、Web は「対象なし」の表示)
- Web は不備を画面の状態(`connection-required`・`namespace-required`)で返し、例外にしない

## 外から入る値は zod で1回 parse する

`localStorage`・SDK が投げる例外・設定ファイルと環境変数・偽プラットフォームの要求のように、
型が保証されない値は、入口で zod のスキーマに1回だけ通す。以降のコードは検査済みの型だけを扱い、
`as` や手書きの型ガードを重ねない。採用の理由は [ADR-0005](adr/0005-libraries-from-tsukumo.md)。

- `schema.safeParse(value)` で受け、`parse` は使わない。失敗は例外にせず戻り値(`undefined` や
  理由つきの結果)に畳む。一括操作が例外を投げない方針([上](#一括操作の失敗は戻り値で持ち回る))と同じ
- 型は `z.infer<typeof schema>` で導き、スキーマと同じ形の `type` を手書きしない
- スキーマは値が入ってくる境界のモジュールに置く。`core` で使うときも Node 専用 API を持ち込まない。
  SDK が例外のクラスを公開していて `instanceof` で型が付くもの(`@gitbeaker/rest` の
  `GitbeakerRequestError`)は zod に通さない。型の付かない Octokit の例外は
  `packages/core/src/github/errors.ts` のスキーマに通し、ほかのモジュールはそこの関数で読む

## remeda は読みやすくなるときだけ使う

手書きの並べ替え・集計・グルーピングが、remeda の関数1つで意図どおりに読めるときだけ使う。
名前付き import で使う(`import { sortBy } from "remeda"`)。

- 行数の削減それ自体は理由にしない
- 標準の慣用句(`map`・`filter`・`Object.entries` など)で差が無いものは寄せない

## Web の横断の状態は zustand、取得の状態は TanStack Query

- 複数の画面・部品にまたがる状態は zustand の store に置く。`create<State>()((set) => ({...}))` の
  形で書く。`persist` は使わない。保存の形が変わり、素の JSON を書く E2E の fixture と利用者の
  保存値が読めなくなるため。保存は `packages/web/lib/storage.ts` の関数(`readJson`・`writeJson` など)で
  読み書きし、zod の schema で検査する。初期値は静的書き出しの初回描画と同じ値にして、マウント後に
  `hydrate()` で保存値へ合わせる(`AppProviders.tsx` の `useHydrateStores` が呼ぶ。実例は
  `features/connection`・`features/theme`)
- API から取る非同期の状態(読み込み中・失敗・成功)は TanStack Query の `useQuery`・`useMutation` に
  任せ、状態機械を手書きしない
- `QueryClient` は `retry: false`・`refetchOnWindowFocus: false`・`refetchOnReconnect: false`・
  `networkMode: "always"`(オフライン中でも押した操作をすぐ走らせ、失敗は失敗として出す)・短い
  `gcTime`(0)で作る。鮮度は問い合わせごとに指定する。画面の移動のあいだ保持する問い合わせだけ、
  問い合わせごとに `gcTime`・`staleTime` を指定する([ADR-0006](adr/0006-keep-query-results-during-navigation.md))。
  保存領域には置かない

## 依存の置き場

**パッケージの中で使うものはそのパッケージの `package.json` に書く**(`CLAUDE.md`)。pnpm は
依存を hoist しないので、root にあるから動く、に頼ると別のパッケージから使ったときに壊れる。

- 例外は、リポジトリ全体に掛けるツール(biome・vitest)。root にだけ置き、root のスクリプトから
  走らせる
- pnpm は依存のビルドスクリプトを既定で実行せず、**未解決のものが残ると `pnpm install` 自体が
  失敗する**(`ERR_PNPM_IGNORED_BUILDS`)。許可/拒否は `pnpm-workspace.yaml` の `allowBuilds` に
  `<パッケージ名>: true|false` で明示する(現在は `esbuild: true` のみ)
- `packageManager` の固定(`pnpm@12.6.0`)を外さない。`allowBuilds` は pnpm 11 以降のキーで、
  pnpm 10 は解釈しない

## タスク番号を書かない

コード・ドキュメントにタスク番号(Beads に登録したタスクの ID と、旧運用の `T-` + 3桁の連番)を書かない。
変更の経緯は Beads のタスクと `docs/history/` 側に持たせ、コードやドキュメントには
「現在どうなっているか」と「なぜそうなっているか」だけを書く。

タスク番号はアーカイブされると意味を失う一方、コード側の記述は残り続けるため、参照先が消えた
死んだ識別子になる。機械的な確認:

```bash
grep -rnE "T-[0-9]{3}" --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=out \
  --exclude-dir=.git . | grep -vE "^(\./)?(develop|docs/history)/"
```

**コミットメッセージは対象外**(この確認はワーキングツリーしか見ない)。件名の先頭にIDを置く
運用は `docs/workflow.md`「コミットメッセージ」が正典。

## まだ決めていないこと

現物に実例が無いか、実例が方針と食い違っているため保留にしている論点。決まったら上の節へ移す。

| 論点                                                            | 現状                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| オプショナルプロパティ(`?:`)を許すか                            | `RunBulkOptions` が `concurrency?: number` / `onOutcome?:` で使っている。`exactOptionalPropertyTypes` は無効                                                                                                                                                                                                                                                                                                                               |
| ファイル内の関数の並び順                                        | `bulk.ts` は非公開の `reasonOf()` が先、公開の `runBulk()` が後。「外から使うものを上」とは逆なので、どちらに寄せるか未決                                                                                                                                                                                                                                                                                                                  |
| プラットフォーム API のエラーを `reason` の文字列にどう落とすか | ステータスコードや理由の文面の整え方が未決。API クライアントの選定と一緒に決まる                                                                                                                                                                                                                                                                                                                                                           |
| Web 側のテストをどこまで書くか                                  | E2E の置き場は決定済み(`packages/e2e`)。`packages/web` の単体テストは、React を import しない純粋なモジュール(`features/execution/` の履歴・確認・行の状態、`features/repositoryExtras/extrasState.ts`、`features/repositorySelection/selection.ts`、`features/writeOperation/historyList.ts`、`lib/externalLinks.ts`、`lib/navGroups.ts`)に限っている(DOM の環境と `@/` の別名を用意していないため)。未決は部品とフックの単体テストの範囲 |
