"use client"

import { usePathname } from "next/navigation"
import { isNavItemActive, NAV_GROUPS } from "../../../../lib/navGroups"

/** ヘッダーのパンくず。ナビのグループ名と画面名の2段。 */
export interface HeaderLocation {
  group: string
  page: string
}

export function useAppHeader(): { location: HeaderLocation | undefined } {
  const pathname = usePathname()

  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (isNavItemActive(pathname, item.href)) {
        return { location: { group: group.label, page: item.label } }
      }
    }
  }
  return { location: undefined }
}
