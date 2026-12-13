import type { RepositoryExtras } from "@git-bulk-maestro/core"

/** ダッシュボードの1行の、追加の取得の状態。 */
export type RowExtras =
  | { status: "loading" }
  | { status: "loaded"; extras: RepositoryExtras }
