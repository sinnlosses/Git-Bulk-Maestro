import type { PlatformKind } from "@git-bulk-maestro/core"

/**
 * 保存する接続設定。
 *
 * 有効な接続は常に1つ(`docs/adr/0001-single-active-connection.md`)なので配列にしない。
 */
export interface StoredConnection {
  kind: PlatformKind
  host: string
  token: string
}

/**
 * `localStorage` のキー。
 *
 * 種別・ホスト・トークンをまとめて1つの JSON として持つ(3つのキーに分けると、片方だけ
 * 書き換わった中途半端な状態が作れてしまうため)。
 */
export const CONNECTION_STORAGE_KEY = "gbm:connection"
