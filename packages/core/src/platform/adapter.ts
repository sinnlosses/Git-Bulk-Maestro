import { z } from "zod"
import type {
  Branch,
  ChangeRequest,
  CiInput,
  CiRun,
  CiRunStart,
  Comparison,
  DatedTag,
  Namespace,
  RefList,
  RepositoryRef,
  RepositorySummary,
  Tag,
} from "../domain/types"
import type { BulkReport } from "../utils/bulk"

/**
 * 対応するプラットフォーム(リポジトリホスティング)の種別。
 *
 * GitHub と GitLab の差はこのディレクトリと `github/` / `gitlab/` に閉じ込め、
 * 呼び出し側には `PlatformKind` と `PlatformAdapter` だけを見せる。
 */
const platformKindSchema = z.enum(["github", "gitlab"])
export type PlatformKind = z.infer<typeof platformKindSchema>

/** 画面に出す順。 */
export const PLATFORM_KINDS: readonly PlatformKind[] =
  platformKindSchema.options

/**
 * 外から来た文字列が `PlatformKind` かを判定する。設定ファイル・環境変数・`localStorage` の
 * 値のように、型の保証が無いところから受け取った値に使う。
 */
export function isPlatformKind(value: string): value is PlatformKind {
  return platformKindSchema.safeParse(value).success
}

/** 接続先の1つ。セルフホストを想定して種別と URL を対で持つ。 */
export interface PlatformEndpoint {
  kind: PlatformKind
  /** API のベース URL(例: `https://api.github.com`、`https://gitlab.example.com`) */
  baseUrl: string
}

/**
 * 利用するプラットフォーム1つへの接続。
 *
 * 有効な接続は常に1つ(`docs/adr/0001-single-active-connection.md`)。トークンを含む値を
 * そのまま結果やログに載せてしまわないよう、接続先とトークンは分けて持つ。
 */
export interface Connection {
  endpoint: PlatformEndpoint
  token: string
}

/**
 * 接続テストで分かったこと。
 *
 * ユーザー名が取得できたことをもって接続成功とする。スコープと有効期限は取得できない
 * 場合があるため任意(GitHub の fine-grained PAT ではスコープが取得できない)。
 */
export interface ConnectionIdentity {
  username: string
  scopes: readonly string[] | undefined
  /** ISO 8601 の日時。取得できないことがある。 */
  expiresAt: string | undefined
}

/**
 * プラットフォームごとの API 呼び出しをまとめた関数テーブル。
 *
 * `github/` と `gitlab/` がこの型の値を組み立てて渡す。クラスにしないのは、テストで一部だけ
 * 差し替えた値を渡せるようにするため。一部しか要らない受け取り側は
 * `Pick<PlatformAdapter, "listTags" | "createTag">` のように絞る。
 */
export interface PlatformAdapter {
  /** 接続できるかを確かめる。失敗は例外で返す。 */
  verifyConnection: () => Promise<ConnectionIdentity>
  listNamespaces: () => Promise<Namespace[]>
  /**
   * 1行ごとの成否を持つ形で返す。`RepositorySummary` に失敗の理由を書く場所が無く、
   * 配列に畳むと失敗した行を黙って落とすことになるため。
   */
  listRepositories: (
    namespace: Namespace,
  ) => Promise<BulkReport<RepositorySummary>>
  listTags: (repository: RepositoryRef) => Promise<Tag[]>
  /**
   * 名前に `text` を含む(大文字と小文字を区別する)タグを、指すコミットの日時を付けて返す。
   * 対象は `listTags` と同じ先頭100件。
   */
  listTagsContaining: (
    repository: RepositoryRef,
    text: string,
  ) => Promise<DatedTag[]>
  /**
   * `tag` が指すコミットより後に、`ref`(タグを打つ対象ブランチ)にコミットがあるか。
   * 「差分がない」の判定に使う。比較対象は常に対象ブランチで、デフォルトブランチではない
   * (対象ブランチの最新コミットにタグを打つため)。
   */
  hasCommitsSince: (
    repository: RepositoryRef,
    tag: Tag,
    ref: string,
  ) => Promise<boolean>
  /** 軽量タグを作る。`ref` はブランチ名で、その最新コミットに付く。 */
  createTag: (
    repository: RepositoryRef,
    name: string,
    ref: string,
  ) => Promise<Tag>
  /** 名前を指定してブランチを1件引く。存在しなければ `undefined`。 */
  findBranch: (
    repository: RepositoryRef,
    name: string,
  ) => Promise<Branch | undefined>
  /**
   * ブランチの一覧を最大 1,000 件取得する。超えたら `truncated` を真にして 1,000 件に切る。
   * 各ブランチのページのリンクはアダプタの中で導出する。
   */
  listBranches: (repository: RepositoryRef) => Promise<RefList<Branch>>
  /**
   * 検索用のタグの一覧を最大 1,000 件取得する。超えたら `truncated` を真にして 1,000 件に切る。
   * `listTags`(先頭の100件。タグ作成の採番用)とは別の取得で、リンクはアダプタの中で導出する。
   */
  listAllTags: (repository: RepositoryRef) => Promise<RefList<Tag>>
  /**
   * `source`(ブランチ名)の最新コミットから `name` のブランチを作る。元ブランチが無い
   * リポジトリでは作成を実行しない(失敗として返る)。
   */
  createBranch: (
    repository: RepositoryRef,
    name: string,
    source: string,
  ) => Promise<Branch>
  /**
   * `source` から `target` への変更リクエストを作る。ブランチの存在は確かめない(事前チェックの
   * 役目で、無ければ作成の失敗として返る)。`draft` の表し方はプラットフォームの差で、
   * このメソッドの中に閉じる。
   */
  createChangeRequest: (
    repository: RepositoryRef,
    request: CreateChangeRequestInput,
  ) => Promise<ChangeRequest>
  /**
   * デフォルトブランチを `name` に変える。変更後のデフォルトブランチを返す。ブランチの存在は
   * 確かめない(事前チェックの役目で、無ければ変更の失敗として返る)。
   */
  setDefaultBranch: (repository: RepositoryRef, name: string) => Promise<string>
  /** 同じ `source` → `target` のオープンな変更リクエストを1件引く。無ければ `undefined`。 */
  findOpenChangeRequest: (
    repository: RepositoryRef,
    source: string,
    target: string,
  ) => Promise<ChangeRequest | undefined>
  /**
   * `source` が `target` より先のコミットを持つか(`target` にまだ無いコミットがあるか)。
   * 変更リクエストを作る意味があるかの判定に使う。`hasCommitsSince` とは比べる相手が違う。
   */
  hasCommitsAhead: (
    repository: RepositoryRef,
    source: string,
    target: string,
  ) => Promise<boolean>
  /**
   * `base` から `head` までのコミット(`head` にあって `base` に無いもの)を、数・一覧・比較の
   * ページのリンクで返す。ref の有無は確かめない(無ければ失敗として返る)。一覧は比較の API が
   * 1回で返す範囲に限り、超えた分は `Comparison.total` にだけ数える。
   */
  compareRefs: (
    repository: RepositoryRef,
    base: string,
    head: string,
  ) => Promise<Comparison>
  /**
   * CI を `ref` で開始する。ブランチとワークフローの存在は確かめない(事前チェックの役目で、
   * 無ければ開始の失敗として返る)。
   */
  startCiRun: (
    repository: RepositoryRef,
    request: StartCiRunInput,
  ) => Promise<CiRunStart>
  /** `ref` の直近の CiRun を1件引く。CiRun が1つも無ければ `undefined`。 */
  findLatestCiRun: (
    repository: RepositoryRef,
    ref: string,
  ) => Promise<CiRun | undefined>
  /**
   * ワークフローがあるか。ワークフローの入力が要るプラットフォーム(`ciWorkflowRequirement()`
   * が `"required"`)だけが呼ぶ。
   */
  findWorkflow: (
    repository: RepositoryRef,
    workflow: string,
  ) => Promise<boolean>
}

export interface StartCiRunInput {
  ref: string
  /** ワークフローの入力が要らないプラットフォームでは `undefined`。 */
  workflow: string | undefined
  inputs: readonly CiInput[]
}

export interface CreateChangeRequestInput {
  source: string
  target: string
  /** 解決済みのタイトル。下書きの接頭辞は含めない。 */
  title: string
  /** そのまま送る本文。 */
  description: string
  draft: boolean
}
