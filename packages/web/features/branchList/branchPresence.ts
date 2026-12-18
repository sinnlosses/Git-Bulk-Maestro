import type { Branch, RefList } from "@git-conductor/core"

/** 1リポジトリのブランチ一覧の取得の状態。 */
export type BranchListState =
  | { status: "loading" }
  | { status: "loaded"; list: RefList<Branch> }
  | { status: "failed"; reason: string }

export interface BranchListEntry {
  /** `repositoryPath()` */
  path: string
  state: BranchListState
}

/** ブランチ名ごとの在りか。 */
export interface BranchPresenceRow {
  name: string
  /** そのブランチがある、取得済みのリポジトリの件数。 */
  presentCount: number
  /** 取得済みで、そのブランチが無いリポジトリのパス。 */
  missing: string[]
}

export interface BranchPresence {
  rows: BranchPresenceRow[]
  /** 取得済みのリポジトリの件数(「ある件数」の分母)。 */
  loadedCount: number
  /** 問い合わせの対象にしたリポジトリの件数。 */
  totalCount: number
  failed: { path: string; reason: string }[]
  /** 上限に達して一部しか取れなかったリポジトリのパス。 */
  truncated: string[]
}

/**
 * リポジトリごとのブランチ一覧を、ブランチ名ごとの在りかに束ねる。取得中と失敗は分母に入れない。
 * 並びは、ある件数の多い順、同数は名前の昇順。
 */
export function summarizeBranchPresence(
  entries: readonly BranchListEntry[],
): BranchPresence {
  const loaded: { path: string; names: Set<string> }[] = []
  const failed: BranchPresence["failed"] = []
  const truncated: string[] = []
  for (const entry of entries) {
    const { state } = entry
    if (state.status === "failed") {
      failed.push({ path: entry.path, reason: state.reason })
    } else if (state.status === "loaded") {
      loaded.push({
        path: entry.path,
        names: new Set(state.list.refs.map((branch) => branch.name)),
      })
      if (state.list.truncated) truncated.push(entry.path)
    }
  }

  const allNames = new Set(loaded.flatMap(({ names }) => [...names]))
  const rows = [...allNames].map((name) => {
    const missing = loaded
      .filter(({ names }) => !names.has(name))
      .map(({ path }) => path)
    return { name, presentCount: loaded.length - missing.length, missing }
  })
  rows.sort(
    (a, b) =>
      b.presentCount - a.presentCount ||
      (a.name < b.name ? -1 : a.name > b.name ? 1 : 0),
  )

  return {
    rows,
    loadedCount: loaded.length,
    totalCount: entries.length,
    failed,
    truncated,
  }
}
