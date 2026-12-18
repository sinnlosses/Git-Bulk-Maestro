import {
  type BulkReport,
  type RepositorySummary,
  repositoryPath,
} from "@git-conductor/core"
import type { QueryClient } from "@tanstack/react-query"
import type { StoredConnection } from "../connection"
import { repositoryListKeyPrefix } from "./repositoryListQuery"

/**
 * デフォルトブランチを変えたリポジトリについて、その接続のリポジトリ一覧の問い合わせの
 * キャッシュの `defaultBranch` を変更後の名前に書き換える。取り直すと `useRepositorySelection`
 * が一覧を取得中にするので、キャッシュを直接書く。
 *
 * Namespace は問わず、接続の一覧すべてを `repositoryPath()` で突き合わせる。`branches` の
 * キーは `repositoryPath()`。一覧がまだ無ければ何もしない。
 */
export function updateDefaultBranches(
  queryClient: QueryClient,
  connection: StoredConnection | undefined,
  branches: ReadonlyMap<string, string>,
): void {
  if (branches.size === 0) return
  queryClient.setQueriesData<BulkReport<RepositorySummary>>(
    { queryKey: repositoryListKeyPrefix(connection) },
    (report) => {
      if (report === undefined) return report
      return {
        ...report,
        outcomes: report.outcomes.map((outcome) => {
          const branch = branches.get(repositoryPath(outcome.repository))
          if (branch === undefined || outcome.status !== "fulfilled") {
            return outcome
          }
          return {
            ...outcome,
            value: { ...outcome.value, defaultBranch: branch },
          }
        }),
      }
    },
  )
}
