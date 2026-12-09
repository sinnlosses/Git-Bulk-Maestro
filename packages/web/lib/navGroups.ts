import {
  GitBranchIcon,
  LayoutDashboardIcon,
  PlugIcon,
  TagIcon,
} from "lucide-react"
import type { NavGroup } from "../types/navigation"

/**
 * サイドバー(`AppSidebar`)とコマンドパレットが共有するナビゲーション定義。
 *
 * 画面を増やすときは `app/<route>/page.tsx` とこの定義を同時に足す。片方だけ足すと、
 * リンク先が存在しない項目がサイドバーとパレットの両方に出る。
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "WORKSPACE",
    items: [
      {
        key: "dashboard",
        label: "ダッシュボード",
        href: "/",
        icon: LayoutDashboardIcon,
      },
    ],
  },
  {
    label: "OPERATIONS",
    items: [
      {
        key: "branch-create",
        label: "ブランチ作成",
        href: "/branch",
        icon: GitBranchIcon,
      },
      { key: "tag-create", label: "タグ作成", href: "/tag", icon: TagIcon },
    ],
  },
  {
    label: "SETTINGS",
    items: [
      {
        key: "connection",
        label: "接続設定",
        href: "/connection",
        icon: PlugIcon,
      },
    ],
  },
]

export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}
