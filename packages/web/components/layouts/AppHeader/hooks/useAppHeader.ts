"use client"

import type { PlatformKind } from "@git-bulk-maestro/core"

export const BRAND_NAME = "Git Bulk Maestro"
export const LOGO_MARK = "⌥"

export interface ConnectedPlatform {
  kind: PlatformKind
  host: string
}

/**
 * 接続設定の状態。
 *
 * 「未設定」と「設定済みだが接続先0件」を取り違えないよう、状態ごとに型を分ける。
 */
export type ConnectionState =
  | { status: "unconfigured" }
  | { status: "connected"; platforms: ConnectedPlatform[] }

function connectionTextOf(connection: ConnectionState): string {
  switch (connection.status) {
    case "unconfigured":
      return "接続先が未設定"
    case "connected":
      return connection.platforms.map((platform) => platform.host).join(" / ")
  }
}

export function useAppHeader() {
  // 接続設定の保存先(フォーマット・localStorage のキー)が未決のため、今は常に未設定。
  // 決まったら AppProviders に置いたコンテキストからここで読む。
  // docs/architecture.md「まだ決まっていないこと」を参照。
  const connection: ConnectionState = { status: "unconfigured" }

  return {
    brandName: BRAND_NAME,
    logoMark: LOGO_MARK,
    connection,
    connectionText: connectionTextOf(connection),
  }
}
