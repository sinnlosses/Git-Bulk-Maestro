"use client"

import {
  computeRefSearchRow,
  createRefMatcher,
  isRefSearchMatched,
  type Namespace,
  type RefSearchMode,
  type RefSearchRow,
  type RefSearchType,
} from "@git-bulk-maestro/core"
import { useCallback, useEffect, useState } from "react"
import type {
  BulkReadResult,
  BulkReadSelection,
  BulkReadState,
} from "../../../../features/bulkRead"
import { useBulkRead } from "../../../../features/bulkRead"
import { useConnection } from "../../../../features/connection"
import { useNamespace } from "../../../../features/namespace"

export const SEARCH_TYPES: readonly RefSearchType[] = ["all", "branch", "tag"]
export const SEARCH_MODES: readonly RefSearchMode[] = ["partial", "regex"]

/** 検索を始めた時点の入力の控え。表示はこの値を使い、入力欄の現在値は使わない。 */
export interface SearchSnapshot {
  query: string
  type: RefSearchType
  mode: RefSearchMode
}

export type SearchResultState = BulkReadState<
  BulkReadResult<RefSearchRow, SearchSnapshot>
>

export type SearchPageState =
  | { status: "connection-required" }
  | { status: "namespace-required" }
  | {
      status: "ready"
      namespace: Namespace
      query: string
      setQuery: (value: string) => void
      type: RefSearchType
      setType: (value: RefSearchType) => void
      mode: RefSearchMode
      setMode: (value: RefSearchMode) => void
      /** 検索語の誤り(空・不正な正規表現)。「検索」を押したときに出し、入力を変えると消える。 */
      queryError: string | undefined
      canSearch: boolean
      search: () => void
      result: SearchResultState
      /** 対象リポジトリの選択。検索できるかと、選択外の行。 */
      selection: BulkReadSelection
      matchedOnly: boolean
      setMatchedOnly: (value: boolean) => void
      /** 表に出す行。「一致ありだけを表示」のときは、一致なしの行を除く。 */
      visibleOutcomes: BulkReadResult<
        RefSearchRow,
        SearchSnapshot
      >["report"]["outcomes"]
    }

export function useSearchPage(): SearchPageState {
  const { connection } = useConnection()
  const { selected } = useNamespace()

  const [query, setQueryState] = useState("")
  const [type, setTypeState] = useState<RefSearchType>("all")
  const [mode, setModeState] = useState<RefSearchMode>("partial")
  const [queryError, setQueryError] = useState<string | undefined>(undefined)
  const [matchedOnly, setMatchedOnly] = useState(false)

  // 結果に紐づく表示の状態(絞り込み)を、結果と一緒に捨てる。
  const resetView = useCallback(() => setMatchedOnly(false), [])

  const bulk = useBulkRead<RefSearchRow, SearchSnapshot>(resetView)
  const { discard } = bulk

  // 入力を変えたら、控えと入力欄が食い違う結果を残さない。
  const setQuery = useCallback(
    (value: string) => {
      setQueryState(value)
      setQueryError(undefined)
      discard()
    },
    [discard],
  )
  const setType = useCallback(
    (value: RefSearchType) => {
      setTypeState(value)
      discard()
    },
    [discard],
  )
  const setMode = useCallback(
    (value: RefSearchMode) => {
      setModeState(value)
      setQueryError(undefined)
      discard()
    },
    [discard],
  )

  // 選択を変えたら結果を捨てる。
  const selectionChanged = bulk.selection.change !== undefined
  useEffect(() => {
    if (selectionChanged) discard()
  }, [selectionChanged, discard])

  if (connection === undefined) return { status: "connection-required" }
  if (selected === undefined) return { status: "namespace-required" }

  const result = bulk.state
  const canSearch =
    result.status !== "loading" &&
    bulk.selection.blockedReason === undefined &&
    query !== ""

  const search = () => {
    const matcher = createRefMatcher(query, mode)
    if (matcher.status === "invalid") {
      setQueryError(matcher.message)
      return
    }
    setQueryError(undefined)
    bulk.start({
      snapshot: { query, type, mode },
      readRow: (adapter, repository) =>
        computeRefSearchRow(adapter, repository, type, matcher.matches),
    })
  }

  const visibleOutcomes =
    result.status === "ready"
      ? result.report.outcomes.filter(
          (outcome) =>
            !matchedOnly ||
            outcome.status === "rejected" ||
            isRefSearchMatched(outcome.value),
        )
      : []

  return {
    status: "ready",
    namespace: selected,
    query,
    setQuery,
    type,
    setType,
    mode,
    setMode,
    queryError,
    canSearch,
    search,
    result,
    selection: bulk.selection,
    matchedOnly,
    setMatchedOnly,
    visibleOutcomes,
  }
}
