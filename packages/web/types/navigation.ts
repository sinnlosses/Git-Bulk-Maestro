import type { PlatformKind } from "@git-bulk-maestro/core"
import type { LucideIcon } from "lucide-react"

export interface NavItem {
  key: string
  /**
   * 項目名。書き込み操作の項目では `WRITE_OPERATION_LABELS` の操作名と同じ中立語にする
   * (進行状況がこの一致で操作の画面を見分ける)。
   */
  label: string
  /**
   * 接続中のプラットフォームの語に替えた表示名。ある項目だけが持つ。画面に出すときは
   * `displayNavLabel()` を通し、`label` を直に表示しない。
   */
  platformLabel?: (kind: PlatformKind) => string
  /** Next.js のルート。`app/<route>/page.tsx` が存在するものだけを載せる。 */
  href: string
  /** サイドバー・コマンドパレットに出すアイコン(lucide-react)。 */
  icon: LucideIcon
}

export interface NavGroup {
  label: string
  items: NavItem[]
}
