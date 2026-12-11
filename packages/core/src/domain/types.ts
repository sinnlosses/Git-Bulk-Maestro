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
