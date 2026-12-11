import { changeRequestLabel, type PlatformKind } from "@git-bulk-maestro/core"
import {
  GitBranchIcon,
  GitCompareIcon,
  GitPullRequestIcon,
  HistoryIcon,
  LayoutDashboardIcon,
  PlayIcon,
  PlugIcon,
  ReplaceIcon,
  SearchIcon,
  TagIcon,
} from "lucide-react"
import type { NavGroup, NavItem } from "../types/navigation"

/**
 * サイドバー(`AppSidebar`)とコマンドパレットが共有するナビゲーション定義。
 *
 * 画面を増やすときは `app/<route>/page.tsx` とこの定義を同時に足す。片方だけ足すと、
 * リンク先が存在しない項目がサイドバーとパレットの両方に出る。
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "ワークスペース",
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
    label: "一括操作",
    items: [
      {
        key: "branch-create",
        label: "ブランチ作成",
        href: "/branch",
        icon: GitBranchIcon,
      },
      { key: "tag-create", label: "タグ作成", href: "/tag", icon: TagIcon },
      {
        key: "change-request",
        label: "変更リクエスト作成",
        platformLabel: (kind) => `${changeRequestLabel(kind)}作成`,
        href: "/change-request",
        icon: GitPullRequestIcon,
      },
      {
        key: "default-branch",
        label: "デフォルトブランチ変更",
        href: "/default-branch",
        icon: ReplaceIcon,
      },
      { key: "ci-run", label: "CI 実行", href: "/ci", icon: PlayIcon },
    ],
  },
  {
    label: "確認",
    items: [
      {
        key: "diff",
        label: "差分レポート",
        href: "/diff",
        icon: GitCompareIcon,
      },
      {
        key: "search",
        label: "ブランチ・タグ検索",
        href: "/search",
        icon: SearchIcon,
      },
      {
        key: "history",
        label: "実行履歴",
        href: "/history",
        icon: HistoryIcon,
      },
    ],
  },
  {
    label: "設定",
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

/**
 * 項目を画面に出すときの名前。表示語を持つ項目は接続中のプラットフォームの語に替え、
 * 未接続(`undefined`)のときは中立の項目名のままにする。
 */
export function displayNavLabel(
  item: NavItem,
  kind: PlatformKind | undefined,
): string {
  if (kind === undefined || item.platformLabel === undefined) return item.label
  return item.platformLabel(kind)
}

export function navItemOf(key: string): NavItem {
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (item.key === key) return item
    }
  }
  throw new Error(`ナビの項目がありません: ${key}`)
}

/** 操作名(`WRITE_OPERATION_LABELS` の値)で引く、「一括操作」の項目の画面。 */
export function bulkOperationHref(operationLabel: string): string | undefined {
  return NAV_GROUPS.filter((group) => group.label === "一括操作")
    .flatMap((group) => group.items)
    .find((item) => item.label === operationLabel)?.href
}

export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}
