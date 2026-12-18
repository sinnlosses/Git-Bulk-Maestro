"use client"

import {
  createConcurrencyLimit,
  createPlatformAdapter,
  DEFAULT_CONCURRENCY,
  loadRepositoryExtras,
  repositoryPath,
} from "@git-conductor/core"
import { useQueries } from "@tanstack/react-query"
import { useConnection } from "../connection"
import { useNamespace } from "../namespace"
import type { RepositoryListState } from "../repositorySelection"
import type { RowExtras } from "./rowExtras"

const FIVE_MINUTES = 5 * 60 * 1000
const THIRTY_MINUTES = 30 * 60 * 1000

/** 全リポジトリの問い合わせで共有する、最新タグと CI を同時に取得するリポジトリの上限。 */
const limitRepositories = createConcurrencyLimit(DEFAULT_CONCURRENCY)

/** 最新タグと直近の CI の問い合わせの鍵の先頭。 */
export const REPOSITORY_EXTRAS_KEY = "repositoryExtras"

const NO_ROWS: ReadonlyMap<string, RowExtras> = new Map()

/**
 * 一覧の各行の最新タグと直近の CI を、リポジトリごとの問い合わせで取得する。届いた行から
 * 反映し、一覧の取得に失敗した行は対象にしない。
 *
 * 結果は問い合わせのキャッシュに載るので、画面を移って戻っても鮮度の期限内なら取り直さない。
 * 期限を過ぎたら、前の値を出したまま裏で取り直す。
 *
 * `onlyPaths` を渡すと、そのパスのリポジトリの分だけ問い合わせる。省略すると全件。
 */
export function useRepositoryExtras(
  list: RepositoryListState,
  onlyPaths?: ReadonlySet<string>,
): ReadonlyMap<string, RowExtras> {
  const { connection } = useConnection()
  const { selected } = useNamespace()

  const summaries =
    list.status === "ready"
      ? list.report.outcomes.flatMap((outcome) =>
          outcome.status === "fulfilled" &&
          (onlyPaths === undefined ||
            onlyPaths.has(repositoryPath(outcome.value.repository)))
            ? [outcome.value]
            : [],
        )
      : []
  const paths = summaries.map((summary) => repositoryPath(summary.repository))

  return useQueries({
    queries:
      connection === undefined || selected === undefined
        ? []
        : summaries.map((summary) => ({
            queryKey: [
              REPOSITORY_EXTRAS_KEY,
              connection,
              selected.path,
              repositoryPath(summary.repository),
              summary.defaultBranch,
            ],
            queryFn: () => {
              const adapter = createPlatformAdapter({
                endpoint: { kind: connection.kind, baseUrl: connection.host },
                token: connection.token,
              })
              return limitRepositories(() =>
                loadRepositoryExtras(adapter, summary),
              )
            },
            staleTime: FIVE_MINUTES,
            gcTime: THIRTY_MINUTES,
          })),
    combine: (results) => {
      if (results.length === 0) return NO_ROWS
      return new Map<string, RowExtras>(
        paths.map((path, index) => {
          const data = results[index]?.data
          return [
            path,
            data === undefined
              ? { status: "loading" }
              : { status: "loaded", extras: data },
          ]
        }),
      )
    },
  })
}
