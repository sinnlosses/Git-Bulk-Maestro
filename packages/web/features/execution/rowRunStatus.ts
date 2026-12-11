import {
  describeWriteArtifact,
  repositoryPath,
  WRITE_OPERATION_DONE_LABELS,
} from "@git-bulk-maestro/core"
import type { WriteRun } from "./types"

/**
 * プレビューの1行に重ねて出す、実行の状態。
 *
 * `runBulk()` は1件の開始を知らせないため、結果が届いていない行は「待機」と「実行中」を
 * 区別せず `pending` にまとめる。
 */
export type RowRunStatus =
  | { status: "pending" }
  | {
      status: "succeeded"
      /** ピルに出す語。操作の定義が種別ごとに持つ。 */
      doneLabel: string
      artifactName: string
      artifactUrl: string | undefined
    }
  | { status: "failed"; reason: string }

/** キーは `repositoryPath()`。 */
export type RowRunStatuses = Readonly<Record<string, RowRunStatus>>

/**
 * 実行1回分の状態を、それまでの行の状態に重ねる。
 *
 * 失敗分のみの再実行は失敗した行だけを持つので、前の実行で成功した行は `previous` の値を残す。
 */
export function mergeRowRunStatuses(
  previous: RowRunStatuses,
  run: WriteRun,
): RowRunStatuses {
  const next: Record<string, RowRunStatus> = { ...previous }
  for (const item of run.items) {
    next[repositoryPath(item.repository)] = { status: "pending" }
  }
  for (const outcome of run.outcomes) {
    const path = repositoryPath(outcome.repository)
    if (outcome.status === "rejected") {
      next[path] = { status: "failed", reason: outcome.reason }
      continue
    }
    const { name, url } = describeWriteArtifact(outcome.value)
    next[path] = {
      status: "succeeded",
      doneLabel: WRITE_OPERATION_DONE_LABELS[outcome.value.kind],
      artifactName: name,
      artifactUrl: url,
    }
  }
  return next
}
