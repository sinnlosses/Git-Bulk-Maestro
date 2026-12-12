import { isPlatformKind, type PlatformKind } from "@git-bulk-maestro/core"
import { z } from "zod"

/**
 * 保存する接続設定。
 *
 * 有効な接続は常に1つ(`docs/adr/0001-single-active-connection.md`)なので配列にしない。
 */
export const storedConnectionSchema = z.object({
  kind: z.custom<PlatformKind>(
    (value) => typeof value === "string" && isPlatformKind(value),
  ),
  host: z.string().min(1),
  token: z.string().min(1),
})

export type StoredConnection = z.infer<typeof storedConnectionSchema>

/**
 * 保存のキー。
 *
 * 種別・ホスト・トークンをまとめて1つの JSON として持つ(3つのキーに分けると、片方だけ
 * 書き換わった中途半端な状態が作れてしまうため)。
 */
export const CONNECTION_STORAGE_KEY = "gbm:connection"
