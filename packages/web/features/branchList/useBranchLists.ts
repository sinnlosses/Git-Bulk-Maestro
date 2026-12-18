"use client"

import {
  type BulkOutcome,
  createConcurrencyLimit,
  createPlatformAdapter,
  DEFAULT_CONCURRENCY,
  type RepositorySummary,
  repositoryPath,
} from "@git-conductor/core"
import { useQueries } from "@tanstack/react-query"
import { useConnection } from "../connection"
import { useNamespace } from "../namespace"
import {
  type BranchListEntry,
  type BranchPresence,
  summarizeBranchPresence,
} from "./branchPresence"

const FIVE_MINUTES = 5 * 60 * 1000
const THIRTY_MINUTES = 30 * 60 * 1000

/** 全リポジトリの問い合わせで共有する、ブランチ一覧を同時に取得するリポジトリの上限。 */
const limitRepositories = createConcurrencyLimit(DEFAULT_CONCURRENCY)

/** ブランチ一覧の問い合わせの鍵の先頭。 */
export const BRANCH_LIST_KEY = "branchList"

/**
 * 渡した行のうち取得に成功したリポジトリのブランチ一覧を、リポジトリごとの問い合わせで取得し、
 * ブランチ名ごとの在りかに束ねる。届いた分から反映する。行が届く前は `undefined`。
 */
export function useBranchLists(
  rows: readonly BulkOutcome<RepositorySummary>[] | undefined,
): BranchPresence | undefined {
  const { connection } = useConnection()
  const { selected } = useNamespace()

  const repositories = (rows ?? []).flatMap((row) =>
    row.status === "fulfilled" ? [row.value.repository] : [],
  )
  const paths = repositories.map(repositoryPath)

  return useQueries({
    queries:
      connection === undefined || selected === undefined
        ? []
        : repositories.map((repository) => ({
            queryKey: [
              BRANCH_LIST_KEY,
              connection,
              selected.path,
              repositoryPath(repository),
            ],
            queryFn: () => {
              const adapter = createPlatformAdapter({
                endpoint: { kind: connection.kind, baseUrl: connection.host },
                token: connection.token,
              })
              return limitRepositories(() => adapter.listBranches(repository))
            },
            staleTime: FIVE_MINUTES,
            gcTime: THIRTY_MINUTES,
          })),
    combine: (results): BranchPresence | undefined => {
      if (rows === undefined) return undefined
      const entries: BranchListEntry[] = paths.map((path, index) => {
        const result = results[index]
        if (result?.data !== undefined) {
          return { path, state: { status: "loaded", list: result.data } }
        }
        if (result?.isError) {
          return {
            path,
            state: {
              status: "failed",
              reason:
                result.error instanceof Error
                  ? result.error.message
                  : String(result.error),
            },
          }
        }
        return { path, state: { status: "loading" } }
      })
      return summarizeBranchPresence(entries)
    },
  })
}
