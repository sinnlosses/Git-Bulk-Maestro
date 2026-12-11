import {
  createPlatformAdapter,
  type PlatformKind,
} from "@git-bulk-maestro/core"
import { FAKE_PLATFORM_TOKEN } from "@git-bulk-maestro/fake-platform"
import { FAKE_PLATFORM_ORIGIN } from "./origins"

type Target = {
  platformRadio: RegExp
  host: string
  scopes: string
  namespaceLabel: string
  changeRequestColumn: string
  changeRequestOperation: string
  /** 作成した変更リクエストのページの URL の末尾(番号を除く)。 */
  changeRequestPath: string
}

export const TARGETS: Record<PlatformKind, Target> = {
  github: {
    platformRadio: /^GitHub/,
    host: `${FAKE_PLATFORM_ORIGIN}/github`,
    scopes: "repo, read:org",
    namespaceLabel: "Organization",
    changeRequestColumn: "未対応のプルリクエスト",
    changeRequestOperation: "プルリクエスト作成",
    changeRequestPath: "/pull/",
  },
  gitlab: {
    platformRadio: /^GitLab/,
    host: `${FAKE_PLATFORM_ORIGIN}/gitlab`,
    scopes: "api",
    namespaceLabel: "グループ",
    changeRequestColumn: "未対応のMR",
    changeRequestOperation: "MR作成",
    changeRequestPath: "/-/merge_requests/",
  },
}

export function adapterFor(target: PlatformKind) {
  return createPlatformAdapter({
    endpoint: { kind: target, baseUrl: TARGETS[target].host },
    token: FAKE_PLATFORM_TOKEN,
  })
}
