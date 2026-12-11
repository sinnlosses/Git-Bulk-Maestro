import {
  type BulkOutcome,
  describeRefSearchStatus,
  REF_LIST_LIMIT,
  type RefSearchRow,
} from "@git-bulk-maestro/core"
import { cn } from "@/lib/utils"

export interface RefSearchStatusProps {
  outcome: BulkOutcome<RefSearchRow>
}

const PILL = {
  matched: "bg-success/12 text-success",
  unmatched: "bg-muted text-muted-foreground",
  failed: "bg-destructive/12 text-destructive",
} as const

const DOT = {
  matched: "bg-success",
  unmatched: "bg-muted-foreground/70",
  failed: "bg-destructive",
} as const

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
    <span className="flex min-w-0 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2.5">
      <span
        className={cn(
          "inline-flex h-5 flex-none items-center gap-1.5 rounded-full px-2 text-xs font-medium whitespace-nowrap",
          PILL[tone],
        )}
      >
        <span
          className={cn("size-1.5 flex-none rounded-full", DOT[tone])}
          aria-hidden="true"
        />
        {label}
      </span>
      {note !== undefined && (
        <span
          className={cn(
            "min-w-0 max-w-full text-sm break-words whitespace-normal",
            tone === "failed" ? "text-destructive" : "text-warning",
          )}
        >
          {note}
        </span>
      )}
    </span>
  )
}
