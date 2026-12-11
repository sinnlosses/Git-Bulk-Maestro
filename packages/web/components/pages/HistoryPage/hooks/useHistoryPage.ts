"use client"

import { useCallback, useEffect, useState } from "react"
import {
  downloadWriteRunHistory,
  readWriteRunHistory,
  useExecution,
} from "../../../../features/execution"
import {
  type HistoryListItem,
  toHistoryListItems,
} from "../../../../features/writeOperation"
import { bulkOperationHref } from "../../../../lib/navGroups"

export interface HistoryListRow extends HistoryListItem {
  /** その操作の画面。操作名が「一括操作」の項目に無い記録では undefined。 */
  operationHref: string | undefined
}

export type HistoryPageState =
  | { status: "loading" }
  | {
      status: "ready"
      items: readonly HistoryListRow[]
      exportAll: () => void
      exportOne: (id: string) => void
    }

export function useHistoryPage(): HistoryPageState {
  const { state: execution } = useExecution()
  const [items, setItems] = useState<readonly HistoryListRow[] | undefined>()

  // 実行が終わると履歴が増えるので、実行の状態が変わるたびに読み直す。
  // biome-ignore lint/correctness/useExhaustiveDependencies: 読み直しの契機として依存に持つ
  useEffect(() => {
    setItems(
      toHistoryListItems(readWriteRunHistory()).map((item) => ({
        ...item,
        operationHref: bulkOperationHref(item.operationLabel),
      })),
    )
  }, [execution.status])

  const exportAll = useCallback(() => {
    downloadWriteRunHistory(readWriteRunHistory())
  }, [])

  const exportOne = useCallback((id: string) => {
    const entry = readWriteRunHistory().find((candidate) => candidate.id === id)
    if (entry !== undefined) downloadWriteRunHistory([entry])
  }, [])

  if (items === undefined) return { status: "loading" }
  return { status: "ready", items, exportAll, exportOne }
}
