"use client"

import type { PlatformKind } from "@git-bulk-maestro/core"
import { useConnection } from "../../../../features/connection"

export const BRAND_NAME = "Git Bulk Maestro"
export const LOGO_MARK = "⌥"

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

function connectionTextOf(connection: ConnectionState): string {
  switch (connection.status) {
    case "unconfigured":
      return "接続先が未設定"
    case "connected":
      return connection.platform.host
  }
}

export function useAppHeader() {
  const { connection: stored } = useConnection()

  const connection: ConnectionState =
    stored === undefined
      ? { status: "unconfigured" }
      : {
          status: "connected",
          platform: { kind: stored.kind, host: stored.host },
        }

  return {
    brandName: BRAND_NAME,
    logoMark: LOGO_MARK,
    connection,
    connectionText: connectionTextOf(connection),
  }
}
