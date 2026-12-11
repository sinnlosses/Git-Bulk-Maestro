/**
 * 一括操作の対象となるリポジトリ1件の参照。
 *
 * どのプラットフォームのものかは持たない。有効な接続は常に1つで、リポジトリごとに
 * 別のプラットフォームを指すことがないため(`docs/adr/0001-single-active-connection.md`)。
 */
export interface RepositoryRef {
  /** GitHub の owner、GitLab のグループ。入れ子は `/` で連結する。 */
  namespace: string
  name: string
}

/** `namespace/name` 形式のパス。両プラットフォームで API のパスに使える共通表現。 */
export function repositoryPath(ref: RepositoryRef): string {
  return `${ref.namespace}/${ref.name}`
}

/** リポジトリの入れ物。GitLab のグループ、GitHub の Organization とユーザー。 */
export interface Namespace {
  kind: "organization" | "user"
  /** API のパスに使う値(例: `acme`、`acme/platform`)。 */
  path: string
  /** 画面に出す名前。 */
  label: string
}

/** ダッシュボードの1行。 */
export interface RepositorySummary {
  repository: RepositoryRef
  defaultBranch: string
  /** プラットフォーム上のリポジトリのページ。取得できないことがある。 */
  webUrl: string | undefined
  /** オープンかつ下書きでない変更リクエストの件数。 */
  openChangeRequestCount: number
}

/** リポジトリのタグ1件。 */
export interface Tag {
  name: string
  commitSha: string
  /** プラットフォーム上のタグのページ。取得できないことがある。 */
  webUrl: string | undefined
}

/** 複数リポジトリへのタグ作成の1件分の依頼。 */
export interface CreateTagRequest {
  repository: RepositoryRef
  /** このリポジトリに付ける、解決済みのタグ名。 */
  name: string
}

export interface ChangeRequest {
  /** リポジトリの中での番号(GitHub の number、GitLab の iid)。 */
  number: number
  /** 下書きの接頭辞を除いた、タイトルの本体。 */
  title: string
  draft: boolean
  /** プラットフォーム上の変更リクエストのページ。取得できないことがある。 */
  webUrl: string | undefined
}

export interface DefaultBranchChange {
  previous: string
  current: string
}

/** リポジトリのブランチ1件。 */
export interface Branch {
  name: string
  commitSha: string
  /** プラットフォーム上のブランチのページ。取得できないことがある。 */
  webUrl: string | undefined
}

/** ref の一覧を種別ごと・1リポジトリごとに取得する件数の上限。 */
export const REF_LIST_LIMIT = 1000

/** ref(ブランチまたはタグ)の一覧の取得結果。上限に達したときは `truncated` が真で、`refs` は一部。 */
export interface RefList<T extends Branch | Tag> {
  refs: T[]
  truncated: boolean
}

/** CiRun の状態。プラットフォームごとの状態をこの6つに写す(写しはアダプタの中に置く)。 */
export type CiRunStatus =
  | "waiting"
  | "running"
  | "succeeded"
  | "failed"
  | "canceled"
  | "other"

/** CI を1回走らせた単位。GitLab のパイプライン、GitHub のワークフロー実行に当たる。 */
export interface CiRun {
  status: CiRunStatus
  /** プラットフォーム上の CiRun のページ。取得できないことがある。 */
  webUrl: string | undefined
}

/** CI の開始時に渡すキーと値。 */
export interface CiInput {
  key: string
  value: string
}

/** CI の開始の結果。 */
export interface CiRunStart {
  /** 開始したブランチ。 */
  ref: string
  /**
   * 開始した CiRun のページ。開始の応答が CiRun を返さないプラットフォームでは、
   * そのブランチの CiRun の一覧のページ。
   */
  webUrl: string | undefined
}

/** 比較の結果に含まれるコミット1件。 */
export interface CommitSummary {
  sha: string
  /** コミットメッセージの1行目。 */
  title: string
  author: string
  /** ISO 8601 の日時。 */
  committedAt: string
  /** プラットフォーム上のコミットのページ。取得できないことがある。 */
  webUrl: string | undefined
}

/**
 * 2点間の比較の結果。`commits` は比較の API が1回で返す範囲に限るため、超えた分は
 * `commits.length < total` で表す。
 */
export interface Comparison {
  /** 比較先にあって比較元に無いコミットの数。 */
  total: number
  commits: CommitSummary[]
  /** プラットフォーム上の比較のページ。取得できないことがある。 */
  webUrl: string | undefined
}
