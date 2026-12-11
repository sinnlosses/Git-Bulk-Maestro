import type { PlatformAdapter } from "../platform/adapter"
import { reasonOf } from "../utils/bulk"
import { latestReleaseTag } from "./pattern"
import type { CiRun, RepositorySummary, Tag } from "./types"

/** 列ごとの取得結果。1列の失敗が他の列を消さない。 */
export type ColumnResult<T> =
  | { status: "ok"; value: T }
  | { status: "failed"; reason: string }

/** ダッシュボードの1行に、一覧の応答のあとで追加に取得する列。 */
export interface RepositoryExtras {
  /** タグ作成の採番と同じ基準の最新タグ。semver のタグが無ければ `undefined`。 */
  latestTag: ColumnResult<Tag | undefined>
  /** デフォルトブランチの直近の CiRun。無ければ `undefined`。 */
  latestCi: ColumnResult<CiRun | undefined>
}

function settle<T, U>(
  result: PromiseSettledResult<T>,
  map: (value: T) => U,
): ColumnResult<U> {
  if (result.status === "fulfilled") {
    return { status: "ok", value: map(result.value) }
  }
  return { status: "failed", reason: reasonOf(result.reason) }
}

/**
 * 最新タグと直近の CiRun を並行に取得する。片方の失敗はもう片方の結果を消さず、
 * 失敗はその列の `failed` として返る(例外は投げない)。
 */
export async function loadRepositoryExtras(
  adapter: Pick<PlatformAdapter, "listTags" | "findLatestCiRun">,
  summary: RepositorySummary,
): Promise<RepositoryExtras> {
  const [tags, ci] = await Promise.allSettled([
    adapter.listTags(summary.repository),
    adapter.findLatestCiRun(summary.repository, summary.defaultBranch),
  ])
  return {
    latestTag: settle(tags, latestReleaseTag),
    latestCi: settle(ci, (run) => run),
  }
}

const EXTRAS_CONCURRENCY = 8

/**
 * 一覧の各行について `loadRepositoryExtras` を並行に回し、1行終わるたびに
 * `onExtras` を完了順で呼ぶ。`loadRepositoryExtras` は例外を投げないので、全行が結果を持つ。
 */
export async function loadAllRepositoryExtras(
  adapter: Pick<PlatformAdapter, "listTags" | "findLatestCiRun">,
  summaries: readonly RepositorySummary[],
  onExtras?: (summary: RepositorySummary, extras: RepositoryExtras) => void,
): Promise<void> {
  let nextIndex = 0
  async function worker(): Promise<void> {
    for (;;) {
      const summary = summaries[nextIndex]
      nextIndex += 1
      if (summary === undefined) return
      onExtras?.(summary, await loadRepositoryExtras(adapter, summary))
    }
  }
  const workerCount = Math.min(EXTRAS_CONCURRENCY, summaries.length)
  await Promise.all(Array.from({ length: workerCount }, () => worker()))
}
