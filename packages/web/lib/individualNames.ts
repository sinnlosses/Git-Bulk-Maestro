import { type RepositoryRef, repositoryPath } from "@git-bulk-maestro/core"

/**
 * 個別入力の入力欄に、プレビューを組み立てた時点から変わった値があるか。
 *
 * 前後の空白は名前の解決で落とすので、比べるときも落とす。キーは `repositoryPath()`。
 */
export function hasPendingIndividualNames(
  repositories: readonly RepositoryRef[],
  current: Readonly<Record<string, string>>,
  snapshot: Readonly<Record<string, string>>,
): boolean {
  return repositories.some((repository) => {
    const path = repositoryPath(repository)
    return (current[path] ?? "").trim() !== (snapshot[path] ?? "").trim()
  })
}
