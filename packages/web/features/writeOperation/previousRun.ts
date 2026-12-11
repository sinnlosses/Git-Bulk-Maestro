import { repositoryPath } from "@git-bulk-maestro/core"
import type { WriteRunHistoryEntry } from "../execution/history"

/** 「前回の実行」の一覧に出す、リポジトリ1件分の行。 */
export interface PreviousRunResultRow {
  repository: string
  succeeded: boolean
  reason: string | undefined
  artifactName: string | undefined
  artifactUrl: string | undefined
}

/**
 * 操作の画面での、直近の実行の記録(`docs/design-mock.md`「前回の実行」)。
 *
 * `ExecutionProgress`(画面の隅の進行状況)が閉じられた後も、直近30日以内であれば
 * 残り続ける(`localStorage` の履歴から読む)。
 */
export type PreviousRunState =
  | { status: "none" }
  | {
      status: "available"
      startedAt: Date
      targetCount: number
      succeededCount: number
      failedCount: number
      rows: readonly PreviousRunResultRow[]
    }

/** 履歴1件のリポジトリごとの結果を、表の行に写す。 */
export function toPreviousRunRows(
  entry: WriteRunHistoryEntry,
): readonly PreviousRunResultRow[] {
  return entry.results.map((result) => ({
    repository: repositoryPath(result.repository),
    succeeded: result.succeeded,
    reason: result.reason,
    artifactName: result.artifact?.name,
    artifactUrl: result.artifact?.url,
  }))
}

export function toPreviousRunState(
  entry: WriteRunHistoryEntry | undefined,
): PreviousRunState {
  if (entry === undefined) return { status: "none" }
  return {
    status: "available",
    startedAt: new Date(entry.startedAt),
    targetCount: entry.targetCount,
    succeededCount: entry.succeededCount,
    failedCount: entry.failedCount,
    rows: toPreviousRunRows(entry),
  }
}
