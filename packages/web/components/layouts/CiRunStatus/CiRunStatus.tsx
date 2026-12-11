import {
  type CiRunStatus as CiRunStatusValue,
  describeCiRunStatus,
} from "@git-bulk-maestro/core"
import { ExternalLink } from "../ExternalLink"
import { StatusPill, type StatusPillTone } from "../StatusPill"

export interface CiRunStatusProps {
  /** `undefined` は CiRun が1つも無いブランチ(「実行なし」)。 */
  status: CiRunStatusValue | undefined
  /** CiRun のページ。あればピルをリンクにする。 */
  href?: string | undefined
}

// 待機中・キャンセル・その他・実行なしは、どれも「結果が出ていない・対象外」なので灰色に揃える。
const PILL_TONE: Readonly<Record<CiRunStatusValue | "none", StatusPillTone>> = {
  running: "active",
  succeeded: "success",
  failed: "danger",
  waiting: "muted",
  canceled: "muted",
  other: "muted",
  none: "muted",
}

/** 直近の CiRun の状態のピル。語は `core` の `describeCiRunStatus()` が持つ。 */
export function CiRunStatus({ status, href }: CiRunStatusProps) {
  const pill = (
    <StatusPill
      tone={PILL_TONE[status ?? "none"]}
      label={describeCiRunStatus(status)}
      className={href !== undefined ? "hover:underline" : undefined}
    />
  )

  if (href === undefined) return pill
  return (
    <ExternalLink
      href={href}
      underline={false}
      className="inline-flex rounded-full"
    >
      {pill}
    </ExternalLink>
  )
}
