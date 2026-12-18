import type { BranchPresence } from "../../../../features/branchList"

/** 候補として出す件数の上限。超えた分は件数だけ出す。 */
export const BRANCH_SUGGESTION_LIMIT = 50

export interface BranchSuggestion {
  name: string
  /** そのブランチがある、取得済みのリポジトリの件数。 */
  presentCount: number
  /** 選択中の取得済みのリポジトリのすべてにある。 */
  inAll: boolean
}

export interface BranchSuggestions {
  /** 先頭 `BRANCH_SUGGESTION_LIMIT` 件まで。並びは在りか一覧と同じ。 */
  items: BranchSuggestion[]
  /** 上限で出せなかった件数。 */
  overflowCount: number
  /** 「ある件数」の分母。 */
  loadedCount: number
  totalCount: number
  /** 一覧の取得がまだ終わっていないリポジトリがある。 */
  loading: boolean
}

/** 入力中の文字(部分一致・大文字と小文字を区別しない)で、在りか一覧を候補に絞る。 */
export function suggestBranchNames(
  presence: BranchPresence,
  filter: string,
): BranchSuggestions {
  const needle = filter.trim().toLowerCase()
  const matched = presence.rows.filter((row) =>
    row.name.toLowerCase().includes(needle),
  )
  const { loadedCount, totalCount, failed } = presence
  return {
    items: matched.slice(0, BRANCH_SUGGESTION_LIMIT).map((row) => ({
      name: row.name,
      presentCount: row.presentCount,
      inAll: row.missing.length === 0,
    })),
    overflowCount: Math.max(0, matched.length - BRANCH_SUGGESTION_LIMIT),
    loadedCount,
    totalCount,
    loading: loadedCount + failed.length < totalCount,
  }
}
