# 完了タスクのアーカイブ

## T-001

**タスク**: core に PlatformAdapter のインターフェースと要件の語彙に沿ったドメイン型を定義する

**difficulty**: opus / **loopable**: N / **dependencies**: なし / **passes**: True

**evidence**:

pnpm check 通過(テスト3件)。packages/core/src/ を platform/ domain/ utils/ に再編し、PlatformAdapter(関数テーブル型)・Connection・ConnectionIdentity・Namespace・RepositorySummary・Tag を定義。
用語を Forge → Platform に統一(17ファイル93箇所、環境変数 GBM_PLATFORM を含む。ユーザー判断)。RepositoryRef から platform を外し、ADR-0001 の不変条件を型で成立させた。
Precheck / Run / ChangeRequest / CiRun / CiInput / TagProtection は使う場所が無いため型を定義せず、用語集で(予定)のまま残した(表示語の関数だけ platform/labels.ts に置いた)。

## 背景

`packages/core/src/platform/adapter.ts` には `PlatformKind` / `PlatformEndpoint` / `RepositoryRef` と
`repositoryPath()` / `platformLabel()` しかなく、プラットフォームアダプタのインターフェースが存在しない。
`packages/core/src/utils/bulk.ts` の `runBulk()` は操作を関数で受け取る形になっている。
要件(`docs/requirements.md`)と用語(`docs/glossary.md`)が確定したので、GitHub と GitLab を同じ形で
扱う境界をまず型で定義する。

## 解くべき論点

- 1つの `PlatformAdapter` にまとめるか、機能ごと(接続 / Namespace / リポジトリ / タグ)に分けるか
- `Namespace` に GitHub の「自分のユーザー」をどう載せるか(`kind: "org" | "user"` を持たせるか)
- UI 表示語の切り替え(GitLab なら「MR」、GitHub なら「プルリクエスト」)をどこに置くか。
  既存の `platformLabel()` の拡張で足りるか
- 今回の縦1本(接続設定 / Namespace / リポジトリ一覧 / タグ作成)に必要なものだけに絞る。
  `CiRun` や `TagProtection` は型だけ置いて実装しない

## やること

1. `docs/glossary.md` の語彙に対応する型を `packages/core/src/platform/` に定義する
   (`Connection` / `Namespace` / `ChangeRequest` / `Precheck` / `Run` など)
2. `PlatformAdapter` のインターフェースを定義する。GitHub / GitLab の実装は空のままでよい
   (実装は T-003 以降)
3. `packages/core/src/index.ts` から公開する
4. 要件と型がどうしても噛み合わない点が出たら、`docs/requirements.md` を書き換えず、
   論点として `evidence` に書いて閉じる

## 完了条件

- `pnpm check`(lint + typecheck + test)が通る
- 定義した型名が `docs/glossary.md` の用語と一致している(`MergeRequest` / `PullRequest` を内部の
  名前に使っていない)
- `packages/core` に `fs` / `path` / `process` の import が無い

## 注意

- HTTP 呼び出しの実装はこのタスクに含めない
- `core` はブラウザでも動く必要がある(CLAUDE.md「`core` は Node 専用 API を使わない」)
- この型がこの先すべてのタスクの土台になるため、形が決まったらユーザーに見せてから進める

## T-002

**タスク**: プラットフォーム API クライアントの方式を決めて ADR に記録する

**difficulty**: opus / **loopable**: N / **dependencies**: なし / **passes**: True

**evidence**:

@octokit/rest ^22.0.1 と @gitbeaker/rest ^43.8.0 を packages/core の依存に追加(ユーザー判断)。docs/adr/0003-official-sdks-for-platform-api.md に理由と却下案を記録。
実測: クライアント JS 584KB → 919KB(+335KB)。skipLibCheck: false にすると @gitbeaker/core の型が Blob を参照していて core の typecheck が壊れることも確認し ADR に記録。
pnpm check 通過(テスト3件)。pnpm install は ERR_PNPM_IGNORED_BUILDS を出さず、allowBuilds の追加も不要だった。

## 背景

`packages/core/package.json` は依存が `typescript` のみで、HTTP クライアントを持たない。
`docs/architecture.md`「まだ決まっていないこと」の1つ目が未決のまま残っている。
`packages/web` は Next.js Static Export(`output: "export"`)でサーバーを持たず、ブラウザから
直接 API を叩くため、**Node 専用の SDK は選べない**。

## 解くべき論点

- `fetch` を直接叩くか、SDK(octokit / @gitbeaker など)を使うか
- SDK を使う場合、ブラウザで動くか・バンドルサイズ・型の質・2つのプラットフォームで揃うか
- エラーの正規化(HTTP ステータス → `BulkOutcome.rejected` の `reason`)をどこでやるか
- レートリミットのヘッダを読むか(要件では退避もリトライもしないが、理由の表示には使う)

## やること

1. 候補を比較し、1つ選ぶ
2. `docs/adr/0003-*.md` に選定理由と却下した案を書く(書式は既存の ADR に倣う)
3. `docs/architecture.md`「まだ決まっていないこと」から API クライアントの項を外す
4. 依存を追加するなら `packages/core/package.json` に入れる(root には置かない)

## 完了条件

- `pnpm check`(lint + typecheck + test)が通る
- `docs/adr/0003-*.md` が存在し、選んだ方式・理由・却下した案が書かれている
- `docs/architecture.md` の未決一覧から API クライアントの項が消えている
- 依存を追加した場合、`packages/core/package.json` に入っていて `pnpm install` が
  `ERR_PNPM_IGNORED_BUILDS` を出さない

## 注意

- ビルドスクリプトを持つ依存を足す場合は `pnpm-workspace.yaml` の `allowBuilds` に明示する
- ロックインを伴う技術選定なので、決める前にユーザーに候補と推奨を見せる

## T-003

**タスク**: core に接続テスト(ユーザー名・スコープ・有効期限の取得)を実装する

**difficulty**: sonnet / **loopable**: Y / **dependencies**: T-001, T-002 / **passes**: True

**evidence**:

pnpm check 通過(テストファイル3・テスト9件。新規6件)。packages/core/src/{github,gitlab}/connection.ts と platform/errors.ts を追加。
SDK のメソッドは型定義で実在を確認: GitHub は rest.users.getAuthenticated()、GitLab は Users.showCurrentUser() と PersonalAccessTokens.show()(GET /personal_access_tokens/self)。
失敗は ConnectionError(kind: unauthorized/unreachable/unknown)で投げる。スコープ・有効期限は取得できなければ undefined にし、それを理由に失敗させない。

## 背景

要件(`docs/requirements.md`「接続設定」)で、接続テストは**ユーザー名の取得をもって成功**とし、
スコープと有効期限は取得できる場合のみ表示する、と決まっている。必要スコープの厳密な検証は
せず、保存を拒否しない。GitHub の fine-grained PAT ではスコープが取得できない。

## 解くべき論点

- 取得できなかった項目の表し方(`undefined` か、`{ known: false }` のような明示か)
- GitHub の classic PAT のスコープをレスポンスヘッダから読む処理を、アダプタのどこに置くか

## やること

1. `PlatformAdapter` に接続テストのメソッドを実装する(GitHub / GitLab の両方)
2. 戻り値はユーザー名を必須、スコープと有効期限を任意とする
3. 認証失敗・ホスト到達不可・その他のエラーを区別して返す
4. 単体テストを `packages/core/src/**/*.test.ts` に追加する(`@octokit/rest` /
   `@gitbeaker/rest` を `vi.mock` でモックする。[ADR-0003](docs/adr/0003-official-sdks-for-platform-api.md))

## 完了条件

- `pnpm check`(lint + typecheck + test)が通る
- GitHub / GitLab それぞれについて、成功・認証失敗・スコープ不明の3ケースのテストがある
- スコープが取得できないことを理由に失敗を返さない

## 注意

- `core` に `process.env` を持ち込まない。トークンは引数で受け取る

## T-004

**タスク**: CLI のグローバルオプションを要件に合わせ、接続設定の解決を実装する

**difficulty**: sonnet / **loopable**: Y / **dependencies**: T-001 / **passes**: True

**evidence**:

pnpm check 通過(テストファイル4・テスト16件。新規7件)。pnpm --filter @git-bulk-maestro/cli dev --help に --targets が出ず、--namespace と --repos が出る。
packages/cli/src/connection.ts を追加。設定ファイル(XDG_CONFIG_HOME 準拠、既定 ~/.config/gbm/config.json)→ 環境変数 GBM_PLATFORM/GBM_HOST/GBM_TOKEN が上書き、の順で解決し、不足時は案内付きの例外にする。
受け入れ時に as キャスト1箇所(isPlatformKind の includes)を .some() に直した(coding-standards「as を使わない」違反)。

## 背景

`packages/cli/src/index.ts` には `--targets <path>` / `--dry-run` / `--concurrency` が生えているが、
要件では**対象リポジトリの定義ファイル(セット)を作らない**と決めた(`docs/adr/0002-small-scale-first.md`)。
接続情報は CLI が `~/.config/gbm/config.json` と環境変数 `GBM_PLATFORM` / `GBM_HOST` / `GBM_TOKEN`
から解決し、Web とは共有しない(`docs/requirements.md`「接続設定」)。

## 解くべき論点

- 設定ファイルが無いときの挙動(対話的に作らない。エラーメッセージで案内する)
- 環境変数とファイルの優先順位(環境変数が上書き)
- 設定ファイルのパスを `XDG_CONFIG_HOME` に従わせるか

## やること

1. `--targets` を外し、`--namespace <name>` と `--repos <a,b>` を足す
2. 接続情報を解決する処理を `packages/cli/src/` に置く(ファイル読み込みと `process.env` の参照は
   `cli` 側に閉じ、`core` には解決済みの値を渡す)
3. 接続が解決できないときは、何をどう設定すればよいかを示して終了する
4. `packages/cli/src/commands/index.ts` のコメントにある「提供する一括操作は未決」を現状に直す

## 完了条件

- `pnpm check`(lint + typecheck + test)が通る
- `pnpm --filter @git-bulk-maestro/cli dev --help` に `--targets` が出ず、`--namespace` と
  `--repos` が出る
- 環境変数だけでも設定ファイルだけでも接続情報が解決でき、環境変数が優先される

## 注意

- `core` に `fs` / `process` を持ち込まない(CLAUDE.md)

## T-006

**タスク**: core に Namespace 一覧の取得を実装する

**difficulty**: sonnet / **loopable**: Y / **dependencies**: T-003 / **passes**: True

**evidence**:

pnpm check 通過(テストファイル6・テスト24件。新規8件)。github/namespaces.ts は users.getAuthenticated() と orgs.listForAuthenticatedUser() を並行で呼び、自分のユーザーを先頭に置く。gitlab/namespaces.ts は Namespaces.all()(GET /namespaces)1回でグループと個人 namespace を賄い、サブグループの再帰呼び出しはしない。
失敗分類を github/errors.ts・gitlab/errors.ts に切り出し、connection.ts と共用にした。
件数の論点: GitHub の Organization 一覧は1ページ目のみ(既定30件)、GitLab は gitbeaker が自動でページングする。ADR-0002 の規模前提でこれで足りると判断した。

## 背景

要件(`docs/requirements.md`「Namespace の選択」)では、GitLab は所属グループ、GitHub は所属
Organization に加えて**自分のユーザーも Namespace として並べる**。サブグループの再帰的な展開は
しない。

## 解くべき論点

- GitHub の「自分のユーザー」を一覧のどこに置くか(先頭か末尾か)
- 件数が多い場合の扱い(要件では想定20件だが、Namespace 自体の件数は別。1ページ目で足りるか)

## やること

1. `PlatformAdapter` に Namespace 一覧の取得を実装する(GitHub / GitLab)
2. 戻り値は `docs/glossary.md` の `Namespace` 型に揃える
3. 単体テストを追加する(`@octokit/rest` / `@gitbeaker/rest` を `vi.mock` でモックする)

## 完了条件

- `pnpm check`(lint + typecheck + test)が通る
- GitHub の結果に自分のユーザーが含まれるテストがある
- GitLab でサブグループを再帰的に展開していない

## 注意

- 表示名(「グループ」/「Organization」)の切り替えは UI 側の責務。`core` は中立語で返す

## T-008

**タスク**: core にリポジトリ一覧の取得(デフォルトブランチ・未対応の変更リクエスト件数)を実装する

**difficulty**: sonnet / **loopable**: Y / **dependencies**: T-006 / **passes**: True

**evidence**:

pnpm check 通過(テストファイル8・テスト32件。新規8件)。1回の一覧取得 + リポジトリ1件あたり1回の変更リクエスト一覧取得で、N リポジトリなら 1+N リクエスト。下書きは取得したオブジェクトのdraft / work_in_progress を見て除外する。
戻り値は BulkReport<RepositorySummary>。RepositorySummary に失敗の理由を書く場所が無く、配列に畳むと失敗した行を落とすため。受け入れ時に PlatformAdapter.listRepositories の宣言もこれに合わせた(実装と型が食い違っていた)。
GitHub の「自分のユーザー」は /user/repos?type=owner を使う(/users/{u}/repos は公開のみ返すため)。

## 背景

要件(`docs/requirements.md`「ダッシュボード」)の列は **リポジトリ / デフォルトブランチ /
未対応の変更リクエスト**。「未対応」は**オープンかつ下書きでない** ChangeRequest の件数。
ページングもキャッシュも持たず、選択中 Namespace の全件を取得する(`docs/adr/0002-small-scale-first.md`)。

## 解くべき論点

- 件数の取得方法(一覧を数えるか、件数だけ返すエンドポイントがあるか)とリクエスト数
- リポジトリ1件の取得に失敗したとき、一覧全体を失敗にするか、その行だけ失敗にするか

## やること

1. `PlatformAdapter` にリポジトリ一覧の取得を実装する(GitHub / GitLab)
2. 各リポジトリについてデフォルトブランチと、オープンかつ下書きでない ChangeRequest の件数を返す
3. 複数リポジトリへの問い合わせは `runBulk()`(`packages/core/src/utils/bulk.ts`)を使う
4. 単体テストを追加する(下書きが除外されることを含む)

## 完了条件

- `pnpm check`(lint + typecheck + test)が通る
- 下書きの ChangeRequest が件数に入らないテストがある
- ページングを実装していない(全件取得で足りる前提)

## 注意

- レートリミットの退避・リトライは実装しない。到達したことが分かる形でエラーを返すだけにする

## T-009

**タスク**: CLI に `gbm repo list` を実装する

**difficulty**: sonnet / **loopable**: Y / **dependencies**: T-004, T-008 / **passes**: True

**evidence**:

pnpm check 通過(テストファイル9・テスト34件)。gbm repo list --help の実出力と、--json が JSON.parse できる形であることを確認。
プラットフォームの分岐を呼び出し側に出さないため、core に createPlatformAdapter() を新設した(kind の switch は core 内の1箇所、default なし。戻り値は実装済みの3メソッドに絞った Pick)。
受け入れ時に、全角を含むテーブルの列が揃っていなかったのを表示幅で詰める形に直した(padEnd は文字数で詰めるため)。

## 背景

要件(`docs/requirements.md`「画面と CLI の対応」)で、ダッシュボードに対応する CLI は
`gbm repo list`。CLI は名詞 → 動詞の順、既定の出力は人間向けのテーブル、`--json` で機械可読。
`packages/cli/src/commands/index.ts` の `registrars` 配列が登録口で、1操作 = 1ファイル。

## やること

1. `packages/cli/src/commands/repo.ts`(名前は既存の規約に合わせる)を作り、`registrars` に足す
2. `--namespace` で対象を指定し、`core` のリポジトリ一覧取得(T-008)を呼ぶ
3. 既定はテーブル、`--json` で JSON を出す
4. 操作のロジックは `core` に置き、CLI 側には出力の組み立てだけを書く

## 完了条件

- `pnpm check`(lint + typecheck + test)が通る
- `gbm repo list --help` が動く
- `--json` の出力が `JSON.parse` できる
- 一括操作のロジックが `packages/cli` に書かれていない(`core` を呼んでいる)

## 注意

- Web と重複するロジックを CLI に書かない(CLAUDE.md)

## T-011

**タスク**: core にタグ名パターンの解決(プレースホルダ・semver 採番・日時)を実装する

**difficulty**: sonnet / **loopable**: Y / **dependencies**: T-001 / **passes**: True

**evidence**:

pnpm check 通過(テストファイル10・テスト47件。新規13件)。packages/core/src/domain/pattern.ts に resolvePattern() を純粋関数として実装。現在時刻とタグ一覧を引数で受け、同じ now なら常に同じ結果になる。
semver は major/minor/patch を数値で比較(v1.10.0 > v1.2.3)。プレリリースは候補から除外。{next-*} は major.minor.patch の完全形に展開する(要件の例 v{next-patch} が使える形)。
解決できないときは例外ではなく PatternResolution の unresolved に理由を載せる(自動採番できません / 不明なプレースホルダ / { が閉じていない)。

## 背景

要件(`docs/requirements.md`「タグ作成 / タグ名の決め方・採番・日時」)で仕様が確定している:

- プレースホルダは `{next-major}` / `{next-minor}` / `{next-patch}` / `{date}` / `{datetime}` /
  `{repo}` / `{namespace}`
- 採番は **semver として解釈できるタグだけを候補**にし(`v` 接頭辞は任意、プレリリースは除外)、
  最大のものの指定された位を +1 する。解釈できるタグが無ければ「自動採番できません」
- `{date}` の既定は `YYYY-MM-DD`(他に `YYYYMMDD` / `YY.MM.DD`)、`{datetime}` の既定は
  `YYYY-MM-DD-HHmm`(他に `YYYYMMDD-HHmm`)。端末のローカルタイムゾーンで解決する
- **日時の値はプレビューを出した時点で固定**し、実行までその値を使う

## 解くべき論点

- 「現在時刻」を外から注入する形(`core` は `Date.now()` を直接呼ばず、引数で受けると固定が楽)
- 未知のプレースホルダや閉じ忘れた `{` の扱い(エラーにするか、そのまま残すか)

## やること

1. パターン解決の関数を `packages/core/src/` に実装する。純粋関数にし、現在時刻とタグ一覧を
   引数で受ける
2. semver の解釈を実装する(`v` 接頭辞は任意、プレリリースは候補から除外)
3. 単体テストを書く。最低限、次のケースを含める:
   - `v1.2.3` と `v1.10.0` が混在したとき `v1.10.0` が基準になる(文字列比較で壊れないこと)
   - `v2.0.0-rc.1` が候補から除外される
   - semver でないタグ(`release-2026-07-02`)しか無いときは「自動採番できません」になる
   - 同じ入力で2回解決したら同じ日時が出る(注入した時刻が使われる)

## 完了条件

- `pnpm check`(lint + typecheck + test)が通る
- 上の4ケースのテストがある
- `Date` の現在時刻を関数の内部で直接取得していない

## 注意

- 日時のタイムゾーンはローカル。UTC に寄せない

## T-012

**タスク**: core にタグ作成と事前チェックを実装する

**difficulty**: sonnet / **loopable**: Y / **dependencies**: T-008, T-011 / **passes**: True

**evidence**:

pnpm check 通過(テストファイル13・テスト64件)。domain/precheck.ts の evaluateTagPrecheck() は追加リクエストなしで分かる3種(自動採番できない / 同名タグ / 差分なし)だけを返し、保護と権限は含めない。github/tags.ts・gitlab/tags.ts は軽量タグのみ(message を渡さない)。
受け入れ時に hasCommitsSince の比較対象を修正した。デフォルトブランチと比べる実装だったが、要件の「差分がない」は対象ブランチ基準なので PlatformAdapter の宣言に ref を足し、実装・配線・テストを対象ブランチ比較に直した(リクエストも2→1に減った)。
createPlatformAdapter() の Pick に listTags / hasCommitsSince / createTag を追加。

## 背景

要件(`docs/requirements.md`「タグ作成」)では、対象ブランチの最新コミットに**軽量タグ**を作成する
(タグメッセージは扱わない)。事前チェックに出すのは**追加のリクエストなしで分かるものだけ**:

- 同名のタグが既にある
- 差分がない(最新タグ以降にコミットが無い)
- 自動採番できない

タグ保護と書き込み権限は事前チェックに含めず、実行時の失敗理由として返す。対象ブランチが無い
リポジトリはタグを作成しない。

## 解くべき論点

- 「最新タグ以降にコミットが無い」の判定方法(比較 API を使うか、タグとブランチの SHA を比べるか)
- 軽量タグの作成は GitHub では ref の作成1回で済む。GitLab との差をアダプタ内でどう吸収するか

## やること

1. 事前チェックを計算する処理を実装する(リポジトリ一覧・タグ一覧・解決済みのタグ名から求める)
2. `PlatformAdapter` にタグ作成を実装する(GitHub / GitLab)。**軽量タグのみ**
3. 複数リポジトリへの適用は `runBulk()` を使い、失敗理由を `BulkOutcome.rejected` に載せる
4. 単体テストを追加する(事前チェックの3種と、対象ブランチが無いリポジトリ)

## 完了条件

- `pnpm check`(lint + typecheck + test)が通る
- 事前チェックにタグ保護と権限の判定が含まれていない
- 注釈付きタグを作る経路が無い
- 対象ブランチが無いリポジトリでタグ作成が実行されないテストがある

## 注意

- 事前チェックが緑でも実行が失敗しうる(保護・権限)。緑を「必ず成功する」と読ませる文言にしない

## T-013

**タスク**: CLI に `gbm tag create` を実装する

**difficulty**: sonnet / **loopable**: Y / **dependencies**: T-009, T-012 / **passes**: True

**evidence**:

pnpm check 通過(テストファイル14・テスト74件。新規10件)。gbm tag create --help の実出力を確認。--dry-run で createTag を一切呼ばないこと、--json が JSON.parse できることをテストで固定。
現在時刻はコマンド内で1回だけ作って全リポジトリで共用する(プレビューと実行で日時が揺れない)。
受け入れ時に、CLI が semver の最大タグ選択を再実装していたのを core の latestReleaseTag() に一本化した(ロジックの重複禁止に触るため)。表とNamespace解決は cli/table.ts・cli/namespace.ts に切り出して repo list と共用。

## 背景

要件(`docs/requirements.md`「タグ作成 / CLI」「実行の共通仕様」):

```sh
gbm tag create --ref release/2026-07-02 --pattern 'v{next-patch}' [--repos a,b] [--dry-run] [--json]
```

`--dry-run` は**事前チェックまで実行し、作られるものの一覧を出して終了する**。既定の出力は
人間向けのテーブル、`--json` で機械可読。

## やること

1. `packages/cli/src/commands/tag.ts` を作り、`registrars` に足す
2. `--ref` と `--pattern` を必須、`--repos` で対象を絞れるようにする
3. `--dry-run` では書き込みを一切行わない
4. 結果はリポジトリごとに成否と理由を出す

## 完了条件

- `pnpm check`(lint + typecheck + test)が通る
- `--dry-run` を付けた実行でプラットフォームへの書き込みが発生しないことが、テストまたは実装上
  明らかである
- `--json` の出力が `JSON.parse` できる
- パターン解決・事前チェック・タグ作成のロジックが `core` にあり、CLI には出力の組み立てだけがある

## 注意

- タグ作成は危険操作ではないので `--yes` は要らない(タイプ確認はデフォルトブランチ変更のみ)
