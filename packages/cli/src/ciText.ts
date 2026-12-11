import { type CiRun, describeCiRunStatus } from "@git-bulk-maestro/core"

export function linkSuffix(url: string | undefined): string {
  return url === undefined ? "" : ` (${url})`
}

/** 直近の CiRun の状態の文。`withLink` を偽にすると、リンクの括弧を付けない。 */
export function latestText(latest: CiRun | undefined, withLink = true): string {
  const status = describeCiRunStatus(latest?.status)
  return withLink ? `${status}${linkSuffix(latest?.webUrl)}` : status
}
