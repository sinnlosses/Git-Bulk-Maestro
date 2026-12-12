"use client"

import {
  downloadWriteRunHistory,
  useWriteRunHistory,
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
  const { entries } = useWriteRunHistory()

  if (entries === undefined) return { status: "loading" }
  return {
    status: "ready",
    items: toHistoryListItems(entries).map((item) => ({
      ...item,
      operationHref: bulkOperationHref(item.operationLabel),
    })),
    exportAll: () => downloadWriteRunHistory(entries),
    exportOne: (id) => {
      const entry = entries.find((candidate) => candidate.id === id)
      if (entry !== undefined) downloadWriteRunHistory([entry])
    },
  }
}
