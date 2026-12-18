import { ciRunLabel, type PlatformKind } from "@git-conductor/core"
import { CircleAlertIcon } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import type { RowExtras } from "../../../features/repositoryExtras"
import { CiRunStatus } from "../CiRunStatus"
import { ExternalLink } from "../ExternalLink"

function ExtrasFailure({ reason }: { reason: string }) {
  return (
    <span
      className="flex min-w-0 basis-full items-center gap-1 text-xs text-destructive"
      title={reason}
    >
      <CircleAlertIcon className="size-3.5 flex-none" aria-hidden="true" />
      <span className="truncate">取得失敗: {reason}</span>
    </span>
  )
}

/** 最新タグのセル。届く前は取得中、失敗は理由、semver のタグが無いときは「なし」。 */
export function LatestTagValue({ extras }: { extras: RowExtras | undefined }) {
  if (extras === undefined || extras.status === "loading") {
    return <Skeleton className="h-4 w-16" aria-label="最新タグを取得中" />
  }
  const result = extras.extras.latestTag
  if (result.status === "failed")
    return <ExtrasFailure reason={result.reason} />
  const tag = result.value
  if (tag === undefined) {
    return <span className="text-muted-foreground">なし</span>
  }
  if (tag.webUrl === undefined) {
    return <span className="font-mono text-[13px]">{tag.name}</span>
  }
  return (
    <ExternalLink href={tag.webUrl} className="font-mono text-[13px]">
      {tag.name}
    </ExternalLink>
  )
}

/** デフォルトブランチの直近の CiRun のセル。届く前は取得中、失敗は理由。 */
export function LatestCiValue({
  extras,
  kind,
}: {
  extras: RowExtras | undefined
  kind: PlatformKind
}) {
  if (extras === undefined || extras.status === "loading") {
    return (
      <Skeleton
        className="h-5 w-16 rounded-full"
        aria-label={`直近の${ciRunLabel(kind)}を取得中`}
      />
    )
  }
  const result = extras.extras.latestCi
  if (result.status === "failed")
    return <ExtrasFailure reason={result.reason} />
  return (
    <CiRunStatus status={result.value?.status} href={result.value?.webUrl} />
  )
}
