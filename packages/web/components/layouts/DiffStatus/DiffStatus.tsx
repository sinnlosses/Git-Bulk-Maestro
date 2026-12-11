import { type DiffRow, describeDiffStatus } from "@git-bulk-maestro/core"
import { cn } from "@/lib/utils"

export interface DiffStatusProps {
  row: DiffRow
}

const PILL: Readonly<Record<DiffRow["status"], string>> = {
  changed: "bg-success/12 text-success",
  unchanged: "bg-muted text-muted-foreground",
  unavailable: "bg-warning/12 text-warning",
}

const DOT: Readonly<Record<DiffRow["status"], string>> = {
  changed: "bg-success",
  unchanged: "bg-muted-foreground/70",
  unavailable: "bg-warning",
}

/** 差分レポートの1行の状態のピル。語は `core` の `describeDiffStatus()` が持つ。 */
export function DiffStatus({ row }: DiffStatusProps) {
  return (
    <span
      className={cn(
        "inline-flex min-h-5 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
        PILL[row.status],
      )}
    >
      <span
        className={cn("size-1.5 flex-none rounded-full", DOT[row.status])}
        aria-hidden="true"
      />
      {describeDiffStatus(row)}
    </span>
  )
}
