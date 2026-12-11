import { DIFF_STATUS_LABEL, type DiffRow } from "@git-bulk-maestro/core"
import { StatusPill, type StatusPillTone, StatusWithNote } from "../StatusPill"

export interface DiffStatusProps {
  row: DiffRow
}

const PILL_TONE: Readonly<Record<DiffRow["status"], StatusPillTone>> = {
  changed: "success",
  unchanged: "muted",
  unavailable: "warning",
}

/**
 * 差分レポートの1行の状態。ピルには短い語だけを入れ、比較できない理由はピルの外に出す。
 * 語は `core` の `DIFF_STATUS_LABEL` が持つ。
 */
export function DiffStatus({ row }: DiffStatusProps) {
  return (
    <StatusWithNote
      pill={
        <StatusPill
          tone={PILL_TONE[row.status]}
          label={DIFF_STATUS_LABEL[row.status]}
        />
      }
      note={
        row.status === "unavailable" && (
          <span className="min-w-0 max-w-full text-sm text-warning break-words whitespace-normal [word-break:auto-phrase]">
            {row.reason}
          </span>
        )
      }
    />
  )
}
