"use client"

import type { LucideIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useState } from "react"
import { useConnection } from "../../../../../../features/connection"
import { displayNavLabel, NAV_GROUPS } from "../../../../../../lib/navGroups"

export interface PaletteItem {
  key: string
  icon: LucideIcon
  title: string
  meta: string
  run: () => void
}

export interface PaletteGroup {
  label: string
  items: PaletteItem[]
}

export interface UseCommandPaletteResult {
  open: boolean
  setOpen: (open: boolean) => void
  openPalette: () => void
  groups: PaletteGroup[]
}

/**
 * ⌘K / Ctrl+K で開く横断検索。
 *
 * 今は `NAV_GROUPS` の画面だけを引く。リポジトリ・操作を足すときは、ここに
 * 候補グループを積む(表示側 `CommandPalette.tsx` は groups を描くだけで、
 * 入力による絞り込みとキーボード操作は cmdk が受け持つ)。
 */
export function useCommandPalette(): UseCommandPaletteResult {
  const router = useRouter()
  const { connection } = useConnection()
  const kind = connection?.kind
  const [open, setOpen] = useState(false)

  const openPalette = useCallback(() => setOpen(true), [])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setOpen((previous) => !previous)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  const groups = useMemo<PaletteGroup[]>(() => {
    const screenItems: PaletteItem[] = NAV_GROUPS.flatMap((group) =>
      group.items.map((item) => ({
        key: `screen:${item.key}`,
        icon: item.icon,
        title: displayNavLabel(item, kind),
        meta: group.label,
        run: () => {
          setOpen(false)
          router.push(item.href)
        },
      })),
    )

    return [{ label: "画面", items: screenItems }]
  }, [router, kind])

  return { open, setOpen, openPalette, groups }
}
