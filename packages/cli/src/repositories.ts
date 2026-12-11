import {
  type BulkOutcome,
  type BulkReport,
  type Namespace,
  type PlatformAdapter,
  type RepositoryRef,
  type RepositorySummary,
  repositoryPath,
} from "@git-bulk-maestro/core"
import { resolveNamespace } from "./namespace"

// 一括操作のコマンドが共通で使う、対象リポジトリの決め方。

type FulfilledOutcome<T> = Extract<BulkOutcome<T>, { status: "fulfilled" }>

function isFulfilled<T>(
  outcome: BulkOutcome<T>,
): outcome is FulfilledOutcome<T> {
  return outcome.status === "fulfilled"
}

// `--repos` はカンマ区切りのリポジトリ名(namespace を含まない)で絞り込む。名前引きは
// `RepositoryRef.name` に対して行う。
export function filterByRepos(
  repositories: readonly RepositoryRef[],
  reposOption: string | undefined,
): RepositoryRef[] {
  if (reposOption === undefined) return [...repositories]

  const names = new Set(
    reposOption
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name.length > 0),
  )

  const matched = repositories.filter((repository) =>
    names.has(repository.name),
  )

  const matchedNames = new Set(matched.map((repository) => repository.name))
  const unknown = [...names].filter((name) => !matchedNames.has(name))
  if (unknown.length > 0) {
    console.error(
      `--repos に指定した次の名前は Namespace 内に見つかりません: ${unknown.join(", ")}`,
    )
  }

  return matched
}

// `listRepositories()` は `RepositorySummary`(デフォルトブランチ・変更リクエスト件数つき)を
// 返すが、一括操作では `RepositoryRef` だけが要る。1件の取得に失敗した行(rejected)は、
// リポジトリ自体が存在するかどうかに関わらずここで除外する(core にリポジトリ参照だけを返す
// 軽量な一覧関数が無いための制約)。
export function fulfilledRowsOfRepositories(
  report: BulkReport<RepositorySummary>,
): RepositoryRef[] {
  return report.outcomes
    .filter(isFulfilled)
    .map((outcome) => outcome.repository)
}

export interface TargetSelectionOptions {
  namespacePath: string | undefined
  reposOption: string | undefined
  /** `--json` のときは進み具合の「取得中...」を出さない(標準出力を JSON だけにするため)。 */
  json: boolean
}

export interface TargetSelection {
  namespace: Namespace
  /** 一括操作の対象。一覧の取得に失敗した行と、`--repos` で外した行を含まない。 */
  repositories: RepositoryRef[]
  /** 一覧の取得に失敗して対象から外した件数。終了コードを 2 にする理由になる。 */
  listingFailed: number
  defaultBranches: ReadonlyMap<string, string>
}

/**
 * 一括操作の対象を決める。Namespace の解決 → 一覧 → `--repos` の絞り込みの順。
 *
 * 一覧の取得に失敗した行は表にも `--json` にも出ないため、外したリポジトリと理由を
 * 標準エラーに1行ずつ出し、終了コードが 2 になった原因を確かめられるようにする。
 */
export async function selectTargetRepositories(
  adapter: Pick<PlatformAdapter, "listNamespaces" | "listRepositories">,
  options: TargetSelectionOptions,
): Promise<TargetSelection> {
  const namespace = await resolveNamespace(
    adapter.listNamespaces,
    options.namespacePath,
  )

  if (!options.json) console.log("取得中...")
  const report = await adapter.listRepositories(namespace)
  for (const outcome of report.outcomes) {
    if (outcome.status === "rejected") {
      console.error(
        `一覧の取得に失敗したため対象から外しました: ${repositoryPath(outcome.repository)}: ${outcome.reason}`,
      )
    }
  }

  const defaultBranches = new Map<string, string>()
  for (const outcome of report.outcomes) {
    if (outcome.status === "fulfilled") {
      defaultBranches.set(
        repositoryPath(outcome.repository),
        outcome.value.defaultBranch,
      )
    }
  }

  return {
    namespace,
    repositories: filterByRepos(
      fulfilledRowsOfRepositories(report),
      options.reposOption,
    ),
    listingFailed: report.failed,
    defaultBranches,
  }
}
