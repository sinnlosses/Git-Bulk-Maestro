"use client"

import { usePathname } from "next/navigation"
import { useConnection } from "../../../../features/connection"
import {
  displayNavLabel,
  isNavItemActive,
  NAV_GROUPS,
} from "../../../../lib/navGroups"

/** ヘッダーのパンくず。ナビのグループ名と画面名の2段。 */
export interface HeaderLocation {
  group: string
  page: string
}

export function useAppHeader(): { location: HeaderLocation | undefined } {
  const pathname = usePathname()
  const { connection } = useConnection()

  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (isNavItemActive(pathname, item.href)) {
        return {
          location: {
            group: group.label,
            page: displayNavLabel(item, connection?.kind),
          },
        }
      }
    }
  }
  return { location: undefined }
}
