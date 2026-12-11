import type { WriteRunHistoryEntry } from "../execution/history"
import { type PreviousRunResultRow, toPreviousRunRows } from "./previousRun"

/** 実行履歴の画面の、実行1回分の行。 */
export interface HistoryListItem {
  id: string
  operationLabel: string
  startedAt: Date
  /** 結果に出てくる Namespace を、初めて出た順に重複なしで並べたもの。 */
  namespaces: readonly string[]
  targetCount: number
  succeededCount: number
  failedCount: number
  rows: readonly PreviousRunResultRow[]
}

/** 並びは入力のまま(並べ替えと30日の判定は `parseWriteRunHistory()` が持つ)。 */
export function toHistoryListItems(
  entries: readonly WriteRunHistoryEntry[],
): HistoryListItem[] {
  return entries.map((entry) => ({
    id: entry.id,
    operationLabel: entry.operationLabel,
    startedAt: new Date(entry.startedAt),
    namespaces: [
      ...new Set(entry.results.map((result) => result.repository.namespace)),
    ],
    targetCount: entry.targetCount,
    succeededCount: entry.succeededCount,
    failedCount: entry.failedCount,
    rows: toPreviousRunRows(entry),
  }))
}
