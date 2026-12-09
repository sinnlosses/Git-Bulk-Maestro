import type {
  BulkOutcome,
  BulkReport,
  RepositoryRef,
  RepositorySummary,
} from "@git-bulk-maestro/core"

// 一括操作のコマンド(`tag create` / `branch create`)が共通で使う、対象リポジトリの絞り込み。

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
// 軽量な一覧関数が無いための制約。詳しくは報告を参照)。
export function fulfilledRowsOfRepositories(
  report: BulkReport<RepositorySummary>,
): RepositoryRef[] {
  return report.outcomes
    .filter(isFulfilled)
    .map((outcome) => outcome.repository)
}
