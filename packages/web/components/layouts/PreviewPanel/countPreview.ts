import type { BulkOutcome } from "@git-bulk-maestro/core"
import type { PreviewCounts } from "./PreviewPanel"

/** 取得に失敗した行は `failed`、対象の行は `target`、それ以外は `excluded` に数える。 */
export function countPreview<Row>(
  outcomes: readonly BulkOutcome<Row>[],
  isTarget: (row: Row) => boolean,
): PreviewCounts {
  const counts = { target: 0, excluded: 0, failed: 0 }
  for (const outcome of outcomes) {
    if (outcome.status === "rejected") counts.failed += 1
    else if (isTarget(outcome.value)) counts.target += 1
    else counts.excluded += 1
  }
  return counts
}
