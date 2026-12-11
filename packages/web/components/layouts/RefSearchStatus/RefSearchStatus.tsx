import {
  type BulkOutcome,
  describeRefSearchStatus,
  REF_LIST_LIMIT,
  type RefSearchRow,
} from "@git-bulk-maestro/core"
import { cn } from "@/lib/utils"
import { StatusPill, type StatusPillTone, StatusWithNote } from "../StatusPill"

export interface RefSearchStatusProps {
  outcome: BulkOutcome<RefSearchRow>
}

const PILL_TONE: Readonly<
  Record<RefSearchRow["status"] | "failed", StatusPillTone>
> = {
  matched: "success",
  unmatched: "muted",
  failed: "danger",
}

/**
 * ref 検索の1行の状態。ピルには短い語だけを入れ、上限に達した注記と取得失敗の理由はピルの外
 * (広い画面では右、狭い画面では下)に出す。語は `core` の `describeRefSearchStatus()` が持つ。
 */
export function RefSearchStatus({ outcome }: RefSearchStatusProps) {
  const tone = outcome.status === "rejected" ? "failed" : outcome.value.status
  const label =
    outcome.status === "rejected"
      ? "取得失敗"
      : describeRefSearchStatus(outcome.value)
  const note =
    outcome.status === "rejected"
      ? outcome.reason
      : outcome.value.truncated
        ? `上限の ${REF_LIST_LIMIT.toLocaleString("en-US")} 件に達したため、結果は一部です`
        : undefined

  return (
    <StatusWithNote
      pill={<StatusPill tone={PILL_TONE[tone]} label={label} />}
      note={
        note !== undefined && (
          <span
            className={cn(
              "min-w-0 max-w-full text-sm break-words whitespace-normal",
              tone === "failed" ? "text-destructive" : "text-warning",
            )}
          >
            {note}
          </span>
        )
      }
    />
  )
}
