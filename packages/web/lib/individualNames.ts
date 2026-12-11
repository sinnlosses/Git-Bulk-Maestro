import {
  type PatternResolution,
  type RepositoryRef,
  repositoryPath,
} from "@git-bulk-maestro/core"

/**
 * 個別入力の値を、パターンと同じ解決結果の形にする。
 *
 * 未入力の行は `unresolved` にして、事前チェックの列に `missingReason` を出す。パターン側の
 * `unresolved`(自動採番できない、など)と同じ見せ方に揃うため、`core` への変更は要らない。
 */
export function resolveIndividualName(
  raw: string,
  missingReason: string,
): PatternResolution {
  const trimmed = raw.trim()
  return trimmed.length > 0
    ? { status: "resolved", value: trimmed }
    : { status: "unresolved", reason: missingReason }
}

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
