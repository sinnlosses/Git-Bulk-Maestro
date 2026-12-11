import {
  type CiRunStatus as CiRunStatusValue,
  describeCiRunStatus,
} from "@git-bulk-maestro/core"
import { cn } from "@/lib/utils"

export interface CiRunStatusProps {
  /** `undefined` は CiRun が1つも無いブランチ(「実行なし」)。 */
  status: CiRunStatusValue | undefined
  /** CiRun のページ。あればピルをリンクにする。 */
  href?: string | undefined
}

// 新しい色は足さず、`RowStatus` のピルと同じトークンを使う。待機中・キャンセル・その他・
// 実行なしは、どれも「結果が出ていない・対象外」なので灰色に揃える。
const PILL: Readonly<Record<CiRunStatusValue | "none", string>> = {
  running: "bg-primary/12 text-foreground",
  succeeded: "bg-success/12 text-success",
  failed: "bg-destructive/12 text-destructive",
  waiting: "bg-muted text-muted-foreground",
  canceled: "bg-muted text-muted-foreground",
  other: "bg-muted text-muted-foreground",
  none: "bg-muted text-muted-foreground",
}

const DOT: Readonly<Record<CiRunStatusValue | "none", string>> = {
  running: "bg-primary animate-pulse motion-reduce:animate-none",
  succeeded: "bg-success",
  failed: "bg-destructive",
  waiting: "bg-muted-foreground/70",
  canceled: "bg-muted-foreground/70",
  other: "bg-muted-foreground/70",
  none: "bg-muted-foreground/70",
}

/** 直近の CiRun の状態のピル。語は `core` の `describeCiRunStatus()` が持つ。 */
export function CiRunStatus({ status, href }: CiRunStatusProps) {
  const key = status ?? "none"
  const pill = (
    <span
      className={cn(
        "inline-flex h-5 flex-none items-center gap-1.5 rounded-full px-2 text-xs font-medium whitespace-nowrap",
        PILL[key],
        href !== undefined && "hover:underline",
      )}
    >
      <span
        className={cn("size-1.5 rounded-full", DOT[key])}
        aria-hidden="true"
      />
      {describeCiRunStatus(status)}
    </span>
  )

  if (href === undefined) return pill
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {pill}
    </a>
  )
}
