import type { LucideIcon } from "lucide-react"

export interface NavItem {
  key: string
  label: string
  /** Next.js のルート。`app/<route>/page.tsx` が存在するものだけを載せる。 */
  href: string
  /** サイドバー・コマンドパレットに出すアイコン(lucide-react)。 */
  icon: LucideIcon
}

export interface NavGroup {
  label: string
  items: NavItem[]
}
