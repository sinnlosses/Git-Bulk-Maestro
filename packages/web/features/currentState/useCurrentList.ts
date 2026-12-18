"use client"

import {
  type BulkOutcome,
  type RepositoryRef,
  type RepositorySummary,
  repositoryPath,
} from "@git-conductor/core"
import { type RowExtras, useRepositoryExtras } from "../repositoryExtras"
import { useRepositorySelection } from "../repositorySelection"

/** プレビュー前の現状の一覧の元になる、選択中の行と選択外。 */
export interface CurrentList {
  /** 選択中のリポジトリの、一覧の取得結果。一覧の並び。 */
  rows: BulkOutcome<RepositorySummary>[]
  /** 選択していないリポジトリ。 */
  outside: RepositoryRef[]
  /** 選択中のリポジトリの最新タグと直近の CI。キーは `repositoryPath()`。 */
  extras: ReadonlyMap<string, RowExtras>
}

const NO_PATHS: ReadonlySet<string> = new Set()

/**
 * 選択中と選択外にリポジトリ一覧を分ける。リポジトリ一覧が届くまでは `undefined`。
 * `withExtras` のときだけ、選択中のリポジトリの分の最新タグと直近の CI を問い合わせる。
 */
export function useCurrentList(options: {
  withExtras: boolean
}): CurrentList | undefined {
  const { list, selectedPaths } = useRepositorySelection()
  const selectedSet = new Set(selectedPaths)
  const extras = useRepositoryExtras(
    list,
    options.withExtras ? selectedSet : NO_PATHS,
  )

  if (list.status !== "ready") return undefined
  const current: CurrentList = { rows: [], outside: [], extras }
  for (const outcome of list.report.outcomes) {
    if (selectedSet.has(repositoryPath(outcome.repository))) {
      current.rows.push(outcome)
    } else {
      current.outside.push(outcome.repository)
    }
  }
  return current
}
