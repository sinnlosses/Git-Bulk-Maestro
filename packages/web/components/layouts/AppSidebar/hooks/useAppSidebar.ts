"use client"

import { type PlatformKind, platformLabel } from "@git-bulk-maestro/core"
import { usePathname } from "next/navigation"
import { useConnection } from "../../../../features/connection"
import {
  displayNavLabel,
  isNavItemActive,
  NAV_GROUPS,
} from "../../../../lib/navGroups"

export const BRAND_NAME = "Git Bulk Maestro"

export interface ConnectedPlatform {
  kind: PlatformKind
  host: string
}

/**
 * 接続設定の状態。
 *
 * 有効な接続は常に1つ(`docs/adr/0001-single-active-connection.md`)なので、
 * 接続先を配列ではなく単数で持つ。
 */
export type ConnectionState =
  | { status: "unconfigured" }
  | { status: "connected"; platform: ConnectedPlatform }

/** サイドバーの下端に出す接続先の2行(見出しと補足)。 */
function connectionLinesOf(connection: ConnectionState): {
  title: string
  detail: string
} {
  switch (connection.status) {
    case "unconfigured":
      return { title: "接続先が未設定", detail: "接続設定を開く" }
    case "connected":
      return {
        title: platformLabel(connection.platform.kind),
        detail: connection.platform.host,
      }
  }
}

export function useAppSidebar() {
  const pathname = usePathname()
  const { connection: stored } = useConnection()

  const connection: ConnectionState =
    stored === undefined
      ? { status: "unconfigured" }
      : {
          status: "connected",
          platform: { kind: stored.kind, host: stored.host },
        }

  const groups = NAV_GROUPS.map((group) => ({
    label: group.label,
    items: group.items.map((item) => ({
      ...item,
      label: displayNavLabel(item, stored?.kind),
      active: isNavItemActive(pathname, item.href),
    })),
  }))

  return {
    brandName: BRAND_NAME,
    groups,
    connection,
    connectionLines: connectionLinesOf(connection),
    connectionActive: isNavItemActive(pathname, "/connection"),
  }
}
