# 用語集

このツール(Git Conductor)で使われるドメイン用語を、日本語表記・対応するコード上の識別子
(型名・関数名など)・定義の3点でまとめたもの。**用語の正典はこのファイル**で、オンボーディング時の
用語辞典として、またドキュメント/コード間の表記ゆれを把握する目的で置く。

**方針**:

- ここに載せるのは*ドメイン用語*のみ。`packages/` の配置基準や Web のコンポーネント規約は
  対象外(`docs/architecture.md` を参照)
- **このファイルが用語の正典**。同じ概念に複数の言い方があるものは、**使う語を1つ選び、
  使わない語を「使わない語」に列挙する**。用語の定義を他のファイルに重複して置かない
  (二重に持つと片方だけ直したときに気づけない)
- **各エントリは今の姿だけを書く。** 採らなかった案・過去の呼び名は載せない(設計判断の経緯は
  `docs/adr/`、要件の決定は `docs/requirements.md`、当時の記録は `docs/history/` が正典)。
  今の挙動の制約・前提は経緯ではないのでここに書く
- 英語識別子は、**すでにコードにあるもの**と**要件が定めていてこれから作るもの**を区別する。
  後者は「(予定)」と書く。実装されたら括弧を外す
- 表記ゆれが見つかったものは、**改名するか据え置くかを決めて結論を書く**。据え置いたものは
  理由も残す(理由が無いと、読むたびに同じ検討をやり直すことになる)

## このファイルの読み方

現時点は通読できる大きさだが、増えたら下の索引で用語を1つ特定し、**その見出しだけ**を
次の形で読む(見出し名で切り出すので、行番号と違って編集で腐らない):

```bash
sed -n '/^### 事前チェック/,/^#\{2,4\} /p' docs/glossary.md
```

### 用語の索引

| 節                                    | 収録している用語                                                                                                                            |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| ## 接続と対象の指定                   | プラットフォーム / 接続 / ホスト / アクセストークン / Namespace / リポジトリ / 選択                                                         |
| ## 一括操作                           | 一括操作 / 書き込み操作・読み取り操作 / 危険操作 / 実行 / 実行履歴 / 実行結果 / 事前チェック / 現状の一覧 / パターン / プレースホルダ / ref |
| ## プラットフォームで呼び名が違うもの | ChangeRequest / CiRun / CiInput / デフォルトブランチ / 軽量タグ                                                                             |
| ## その他の注記                       | 「トークン」の多義 / 「グループ」は表示語 / 「セット」は採らなかった語 / 「差分がない」の意味                                               |

## 接続と対象の指定

### プラットフォーム

- **英語識別子**: `PlatformKind`(`"github" | "gitlab"`)・`PlatformEndpoint`・`PlatformAdapter`
  (`packages/core/src/platform/adapter.ts`)・`platformLabel()`(`platform/labels.ts`)
- **定義**: リポジトリをホストするサービス。GitHub と GitLab を同等に扱い、両者の差は
  `packages/core/src/platform/` のアダプタに閉じる。
- **呼び出し側に出さないもの**: 「GitHub のときだけ」の分岐を `cli` / `web` に書かない
  (`CLAUDE.md`)。呼び出し側が見るのは `PlatformKind` と共通インターフェースだけ。
- **使わない語**: フォージ、プロバイダ、ホスティングサービス、リモート

### 接続

- **英語識別子**: `Connection`・`ConnectionIdentity`(接続テストの結果。`platform/adapter.ts`)
- **定義**: 利用するプラットフォーム1つへの接続。種別・ホスト・アクセストークンの組。
- **有効なものは常に1つ**: 1回の一括操作が2つのプラットフォームをまたぐことはない
  (`docs/adr/0001-single-active-connection.md`)。切り替えは接続設定の上書きで行う。
- **保存先が実行環境で違う**: Web は `localStorage`、CLI は `~/.config/gcon/config.json` と
  環境変数 `GCON_PLATFORM` / `GCON_HOST` / `GCON_TOKEN`。**両者は共有しない**
  (`docs/requirements.md`「接続設定」)。
- **使わない語**: アカウント、プロファイル、環境

### ホスト

- **英語識別子**: `PlatformEndpoint.baseUrl`
- **定義**: 接続先の API のベース URL(例: `https://api.github.com`、
  `https://gitlab.example.com`)。セルフホストを前提に、種別と対で持つ。
- **URL からプラットフォーム種別を判定しない**: セルフホストの GitLab も GitHub Enterprise Server も
  任意のドメインを取るため、`git.example.com` がどちらかは URL から判別できない。種別は常に
  明示的に選ぶ(`docs/requirements.md`「接続設定」)。
- **使わない語**: エンドポイント、サーバー、インスタンス

### アクセストークン

- **英語識別子**: `Connection.token`
- **定義**: プラットフォームの API を呼ぶための個人アクセストークン。GitLab の PAT、GitHub の
  classic / fine-grained PAT。
- **スコープを厳密に検証しない**: GitHub の fine-grained PAT はスコープを取得できないため、
  足りないと誤判定して保存を拒否しうる。接続テストはユーザー名の取得をもって成功とし、
  スコープと有効期限は取得できた場合のみ表示する。
- **表記ゆれ**: 「トークン」はパターンのプレースホルダを指す語としても使われがち。
  後者は**プレースホルダ**と呼ぶ(下の「その他の注記」)。
- **使わない語**: トークン(単独では使わない。下の「その他の注記」)、APIキー、認証情報

### Namespace

- **英語識別子**: `Namespace`・`RepositoryRef.namespace`(`packages/core/src/domain/types.ts`)・
  `namespaceLabel()`(表示語。`platform/labels.ts`)
- **定義**: リポジトリの入れ物。GitLab のグループ、GitHub の Organization およびユーザーに
  当たる。選べるのは1つで、その選択はダッシュボードを含むすべての画面の対象範囲に適用される。
- **サブグループを再帰的に展開しない**: 入れ子のグループを使わない前提
  (`docs/requirements.md`「Namespace の選択」)。型としては `/` で連結した入れ子を表現できる
  ままにしてある。
- **GitHub では自分のユーザーも Namespace**: Organization に加えて、ユーザー所有の
  リポジトリも対象になりうるため、一覧に並べる。
- **使わない語**: グループ、Organization、オーナー(いずれも UI の表示語であって内部の名前ではない)

### リポジトリ

- **英語識別子**: `RepositoryRef`・`repositoryPath()`・`RepositorySummary`(一覧の1行)・
  `RepositorySummary.webUrl`(リポジトリのページ)(`packages/core/src/domain/types.ts`)、
  `loadRepositoryExtras()`・`RepositoryExtras`(一覧の応答のあとに取る最新タグと直近の CI。
  `packages/core/src/domain/repositoryExtras.ts`)
- **定義**: 一括操作の対象となる単位。`namespace/name` で一意に指す。
  `repositoryPath()` が返す `namespace/name` 形式は両プラットフォームで API のパスに使える共通表現。
- **表記ゆれ**: GitLab は同じものを「プロジェクト」と呼ぶが、**このリポジトリでは
  「リポジトリ」に統一する**。GitLab の画面の語に寄せると GitHub 側の読者が迷い、
  `RepositoryRef` という既存の型名とも食い違うため。
- **使わない語**: プロジェクト(GitLab の呼称)、リポ

### 選択

- **英語識別子**: `RepositorySelection`(Web の `features/repositorySelection`。選択したリポジトリと、確認済みのリポジトリを持つ)
- **定義**: 選択中の Namespace のリポジトリのうち、一括操作の対象として選んだ部分。
  すべての一括操作の画面に適用される。
- **Namespace ごとにブラウザに記憶する**: 名前を付けて保存する機能ではない(下の
  「『セット』は採らなかった語」)。CLI は記憶を持たず、`--repos` で毎回指定する。
- **増えたリポジトリを自動で選択しない**: 前回の選択以降に Namespace に増えたリポジトリは
  「新規」と表示するだけにする。知らないうちに書き込みの対象が増えるのを防ぐため
  (`docs/requirements.md`「対象リポジトリの選択」)。
- **一覧での3区分**: 選択していて事前チェックを通ったものが**対象**、選択しているが
  事前チェックで外れたものが**対象外**、選択していないものが**選択外**。
- **使わない語**: セット、フィルタ、スコープ、絞り込み(絞り込みはパネルの中の名前検索を指す)

## 一括操作

### 一括操作

- **英語識別子**: `runBulk()`・`RunBulkOptions`(`packages/core/src/utils/bulk.ts`)
- **定義**: 複数のリポジトリに対し、同じ意図の変更または問い合わせを1回の指示で適用すること。
- **1件の失敗で全体を止めない**: `runBulk()` は例外を投げずに失敗を `rejected` として記録し、
  残りの対象を続行する。これが一括操作の前提。
- **使わない語**: バッチ、ジョブ、一斉処理

### 書き込み操作 / 読み取り操作

- **英語識別子**: 書き込み操作の種別は `WriteOperationKind`、操作名は `WRITE_OPERATION_LABELS`
  (`packages/core/src/domain/writeOperation.ts`)。書き込み操作の画面の共通部分は
  `useWriteOperation()`(`packages/web/features/writeOperation/`)、CLI は `runBulkWrite()`
  (`packages/cli/src/bulkWrite.ts`)。読み取りの土台は `useBulkRead()`
  (`packages/web/features/bulkRead/`)で、書き込み操作のプレビューもこれを通る
- **定義**: 書き込み操作はプラットフォームの状態を変える一括操作(タグ作成・ブランチ作成・
  変更リクエスト作成・CI実行・デフォルトブランチ変更)。読み取り操作は変えないもの
  (ダッシュボードの同期・CI の状態の確認・ブランチ/タグ検索・差分レポート)。
- **同時実行の扱いが違う**: 書き込み操作はアプリ全体で同時に1つだけ。読み取り操作は並行して
  よい(`docs/requirements.md`「実行の共通仕様」)。
- **使わない語**: 更新系、破壊的操作、参照系、取得

### 危険操作

- **英語識別子**: 確認の定義は `WRITE_OPERATION_CONFIRMATIONS`、確認のダイアログに出す変更の内容は
  `describeWriteChange()`(`packages/core/src/domain/writeOperation.ts`)。確認の定義を持つ種別が
  危険操作で、いまは `change-default-branch` だけ。タイプ入力の操作名は `change-default`
- **定義**: 実行の前に、Web は操作名のタイプ入力を、CLI は `--yes` を求める書き込み操作。
  **デフォルトブランチ変更だけ**が当たる(`docs/requirements.md`「デフォルトブランチ変更」)。
- **使わない語**: 破壊的操作、要注意操作

### 実行

- **英語識別子**: `WriteRun`・`WriteRunItem`・`WriteRunOutcome`
  (`packages/web/features/execution/types.ts`)。1件の入力は `WriteItemInput`、作成物は
  `WriteArtifact`(`packages/core/src/domain/writeOperation.ts`)。書き込み操作の実行だけがこの単位を持つ
  (読み取り操作は同時実行の制限も履歴も持たないため)
- **定義**: 一括操作を1回走らせた単位。対象リポジトリごとの成否をまとめて持つ。
- **1件ごとの入力を実行に持たせる**: 失敗分のみの再実行が同じ入力(対象ブランチ・解決済みの
  タグ名)を使うため。名前を作り直すと `{datetime}` が動いて別の名前になる。
- **途中経過は残らない**: Web はサーバーを持たないため、タブを閉じる・再読み込みすると
  実行は中断され、途中経過は復元できない。離脱前に確認を出す。
- **履歴は直近30日**: `localStorage` に保持し、超えたものは自動削除。残したいものは JSON で
  書き出す。CLI は履歴を持たず `--json` の出力を使う。
- **使わない語**: ジョブ、タスク、実行結果(別の用語)

### 実行履歴

- **定義**: 直近30日の書き込み操作の実行を一覧する Web の画面(`/history`)。保存は
  `localStorage` で、確認と書き出しだけを行う(再実行は操作の画面の「前回の実行」から)。
- **使わない語**: ログ

### 実行結果

- **英語識別子**: `BulkOutcome`(1リポジトリ分)・`BulkReport`(全体)
  (`packages/core/src/utils/bulk.ts`)
- **定義**: `BulkOutcome` は `fulfilled` / `rejected` のいずれかで、リポジトリと値または理由を
  持つ。`BulkReport.outcomes` は**入力と同じ順**で、進捗通知(`onOutcome`)の完了順とは一致しない。
- **使わない語**: レポート、サマリ、ステータス

### 事前チェック

- **英語識別子**: 操作ごとに `<操作>PrecheckResult` と `evaluate<操作>Precheck()`。タグ作成は
  `TagPrecheckResult`(`packages/core/src/domain/precheck.ts`)、ブランチ作成は
  `BranchPrecheckResult`(`packages/core/src/domain/branch.ts`)
- **定義**: 実行前に、**追加のリクエストなしで分かる範囲**で判定した各リポジトリの可否。
  タグ作成では「同名のタグが既にある」「差分がない」「自動採番できない」。ブランチ作成では
  「名前が決まらない」「元ブランチが無い」「同名のブランチが既にある」(`BranchPrecheckResult`)。
- **プラットフォーム側の保護設定と権限を含めない**: タグ保護や書き込み権限は実行して初めて確実に
  分かるため、事前チェックが緑でも失敗しうる。緑が嘘をつくのを避けるため、これらは実行時の
  失敗理由として見せる(`docs/requirements.md`「タグ作成 / 一覧」)。
- **使わない語**: バリデーション、検証、プリフライト

### 現状の一覧

- **英語識別子**: `CurrentStateList`(`packages/web/components/layouts/CurrentStateList/`)
- **定義**: プレビューを作る前に、プレビューの枠へ出す、選択中のリポジトリの現状の表。
  リポジトリ一覧の取得済みの値だけで描き、入力中の名前や事前チェックは含めない。プレビューを
  作ると、プレビューの表に置き換わる。
- **使わない語**: スナップショット(プレビューの控えの英語識別子 `Snapshot` と紛らわしい)

### パターン

- **英語識別子**: 型としては持たず、文字列で扱う。分解は `parsePattern()`、解決は `resolvePattern()`・
  `resolveBranchPattern()` で、結果は `PatternResolution`(`packages/core/src/domain/pattern.ts`・
  `branch.ts`)
- **定義**: タグ名やブランチ名を一括で決めるための雛形。リポジトリごとにプレースホルダを
  置換して実際の名前になる。
- **個別入力とは排他**: 1件だけ違う名前を付けたい場合は、選択を分けて2回実行する
  (`docs/requirements.md`「タグ名の決め方」)。
- **プリセット保存は持たない**: 「最後に使ったパターン」を画面ごとに記憶するだけ。
- **使わない語**: テンプレート、フォーマット、命名規則

### プレースホルダ

- **英語識別子**: なし(パターン文字列中の `{...}`)
- **定義**: パターンの中の置換対象。タグ作成で使えるのは `{next-major}` / `{next-minor}` /
  `{next-patch}` / `{date}` / `{datetime}` / `{repo}` / `{namespace}`。ブランチ作成で使えるのは
  `{date}` / `{datetime}` / `{repo}` / `{namespace}`(`BRANCH_PLACEHOLDER_NAMES`)。
- **`{next-*}` は semver として解釈できるタグだけを見る**: `v` 接頭辞は任意、プレリリースは
  候補から除外。解釈できるタグが1つも無いリポジトリは「自動採番できません」になる。
- **日時はプレビュー時に固定する**: `{date}` / `{datetime}` は端末のローカルタイムゾーンで
  解決し、一覧にプレビューを出した時点の値を実行まで使う。表示したものがそのまま作られる
  ことを保証するため(実行の瞬間に評価すると、日付が変わる境目で表示と結果がずれる)。
- **表記ゆれ**: 「トークン」と呼ばない(アクセストークンと紛らわしい)。

### ref

- **英語識別子**: `RefSpec`(差分レポートの「ref の指定」。解釈は `parseRefSpec()`、リポジトリごとの
  名前への解決は `resolveRef()`。所在は `packages/core/src/domain/diff.ts`)
- **定義**: ブランチまたはタグを指す名前。ブランチ・タグ検索の対象と、差分レポートの
  比較元・比較先がこれに当たる。
- **差分レポートでは相対の指定を持つ**: `@default`(デフォルトブランチ)・`@latest-tag`
  (最新タグ)・`@latest-tag:<文字列>`(名前にその文字列を含むタグのうち、指すコミットの日時が
  最新のタグ)は、リポジトリごとに実際の名前へ解決する。それ以外の文字列はブランチ名として
  扱う(`docs/requirements.md`「差分レポート」)。
- **ref の検索**: 名前でブランチとタグを横断して探す読み取り操作(`docs/requirements.md`
  「ブランチ・タグ検索」)。種別は `RefSearchType`(`branch`・`tag`・`all`)、照合方法は
  `RefSearchMode`(`partial`・`regex`)。照合器は `createRefMatcher()`(不正な式と空の検索語は
  `invalid` で返す)、1リポジトリぶんの結果は `RefSearchRow`(一致した ref は `RefMatch`、
  上限に達したかは `truncated`)を `computeRefSearchRow()` で組み立てる。所在は
  `packages/core/src/domain/refSearch.ts`。取得の上限は `REF_LIST_LIMIT`(種別ごと・1リポジトリ
  あたり 1,000 件)。
- **使わない語**: 参照、リファレンス、リビジョン

## プラットフォームで呼び名が違うもの

内部の名前は中立語を使い、**UI に出す文字列だけ**を接続中のプラットフォームの語に切り替える。
表示語を型名・変数名に持ち込むと、接続先を切り替えたときに名前が嘘になる。

- **使わない語**: トークン(アクセストークンと紛らわしい)、変数、マクロ

### ChangeRequest

- **英語識別子**: `ChangeRequest`(型。`domain/types.ts`)、`changeRequestLabel()`(表示語。
  `platform/labels.ts`)、`resolveChangeRequestTitle()`・`evaluateChangeRequestPrecheck()`・
  `computeChangeRequestPreviewRow()`(`domain/changeRequest.ts`)、書き込み操作の種別キー
  `create-change-request`、CLI は `gcon cr create`、Web のルートは `/change-request`
- **定義**: ブランチの変更を別のブランチへ取り込む提案。GitLab のマージリクエスト、GitHub の
  プルリクエストに当たる。
- **UI の表示語**: GitLab 接続時は「MR」、GitHub 接続時は「プルリクエスト」。
- **ダッシュボードの「未対応」**: オープンかつ**下書きでない**もの。下書きは「まだ見なくていい」
  という意思表示なので、数えると件数が濁る。
- **使わない語**: MR、PR、マージリクエスト、プルリクエスト(いずれも UI の表示語で、内部の名前には使わない)

### CiRun

- **英語識別子**: `CiRun`・`CiRunStatus`・`CiRunStart`・`describeCiRunStatus()`・`ciRunLabel()`(表示語。`platform/labels.ts`)
- **定義**: リポジトリの CI を1回走らせた単位。GitLab のパイプライン、GitHub のワークフロー
  実行に当たる。
- **定期実行の一覧は両プラットフォームで揃わない**: GitLab は pipeline schedules を API で一覧できるが、
  GitHub は `on: schedule` がワークフローの YAML の中にしかなく API から取れない。このため
  ダッシュボードに「定期パイプライン」列を作らないと決めている。
- **使わない語**: パイプライン、ワークフロー、ビルド、ジョブ

### CiInput

- **英語識別子**: `CiInput`
- **定義**: CI実行の開始時に渡すキーと値。GitLab の CI/CD 変数、GitHub の
  `workflow_dispatch` の入力に当たる。
- **使わない語**: 変数、パラメータ、環境変数

### デフォルトブランチ

- **英語識別子**: `RepositorySummary.defaultBranch`。変更する操作は `WriteOperationKind` の
  `change-default-branch`、アダプタは `PlatformAdapter.setDefaultBranch()`、変更前後の組は
  `DefaultBranchChange`
- **定義**: リポジトリの既定のブランチ。両プラットフォームで同じ概念・同じ呼び名なので中立語を
  作らない。
- **変更は危険操作**: オープン中の変更リクエストのターゲット、CI 設定、クローン済みの
  ローカル環境に影響する。唯一、実行前に操作名のタイプ入力を求める操作
  (`docs/requirements.md`「実行の共通仕様」)。

### 軽量タグ

- **英語識別子**: `Tag`(`packages/core/src/domain/types.ts`)・`PlatformAdapter.createTag()`・
  `Tag.webUrl`(一覧と作成の応答に含まれないため、アダプタがリポジトリのページから導出する)
- **定義**: コミットを直接指す ref だけのタグ。メッセージを持つ注釈付きタグと対になる語。
- **このツールは軽量タグしか作らない**: タグメッセージを扱わないと決めたため
  (`docs/requirements.md`「タグ作成」)。注釈付きタグは GitHub ではタグオブジェクトの作成と
  ref の作成で2リクエストになり、プラットフォーム間で手順も揃わない。

## その他の注記

- **使わない語**: タグ(単独では注釈付きタグと区別できない場面がある)

### 「トークン」の多義

「トークン」はアクセストークンと、パターン中の `{date}` のような置換対象の両方を指せる。
**前者だけを「トークン」と呼び、後者は「プレースホルダ」と呼ぶ。** 後者は画面の文言にも
出るため、同じ語を使うと「トークンを入力してください」がどちらの話か判断できなくなる。

### 「グループ」は UI の表示語であって内部の名前ではない

GitLab の画面に合わせて「グループ」と表示するが、内部の名前は `Namespace` で統一する。
GitHub 接続時は同じものが「Organization」と表示される。**表示語を型名・変数名に持ち込むと、
接続先を切り替えたときに名前が嘘になる。**

### 「セット」は採らなかった語

リポジトリ集合を保存して名前を付ける機能(仮モデルの「セット」)は作らないと決めている
(`docs/adr/0002-small-scale-first.md`)。**この語を新しい意味で再利用しない**
(`docs/design-mock.md` が仮モデルの語として説明しているため、別の意味で使うと読者が混乱する)。

### 「差分がない」の意味

タグ作成の文脈では「**最新タグ以降にコミットが無い**」を指す。ブランチ間の差分の有無
(変更リクエスト作成の文脈)とは別なので、どちらの話かが文脈から決まらない場所では
「最新タグ以降にコミットが無い」と書き下す。
