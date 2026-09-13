"use client"

import { useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useState } from "react"
import { NAV_GROUPS } from "../../../../../../lib/navGroups"

export interface PaletteItem {
  key: string
  icon: string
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
  openPalette: () => void
  closePalette: () => void
  query: string
  setQuery: (value: string) => void
  groups: PaletteGroup[]
  activeIndex: number
  setActiveIndex: (index: number) => void
  totalCount: number
  onKeyDown: (event: React.KeyboardEvent) => void
}

/**
 * ⌘K / Ctrl+K で開く横断検索。
 *
 * 今は `NAV_GROUPS` の画面だけを引く。リポジトリ・操作を足すときは、ここに
 * 候補グループを積む(表示側 `CommandPalette.tsx` は groups を描くだけ)。
 */
export function useCommandPalette(): UseCommandPaletteResult {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [activeIndex, setActiveIndex] = useState(0)

  const openPalette = useCallback(() => {
    setQuery("")
    setActiveIndex(0)
    setOpen(true)
  }, [])

  const closePalette = useCallback(() => setOpen(false), [])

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
    const keyword = query.trim().toLowerCase()

    const screenItems: PaletteItem[] = NAV_GROUPS.flatMap((group) =>
      group.items.map((item) => ({
        key: `screen:${item.key}`,
        icon: item.icon,
        title: item.label,
        meta: group.label,
        run: () => {
          closePalette()
          router.push(item.href)
        },
      })),
    ).filter(
      (item) => keyword === "" || item.title.toLowerCase().includes(keyword),
    )

    return screenItems.length > 0 ? [{ label: "画面", items: screenItems }] : []
  }, [query, router, closePalette])

  const flatItems = useMemo(
    () => groups.flatMap((group) => group.items),
    [groups],
  )

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault()
        closePalette()
        return
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault()
        const delta = event.key === "ArrowDown" ? 1 : -1
        setActiveIndex((previous) => {
          const count = flatItems.length
          if (count === 0) return 0
          return (previous + delta + count) % count
        })
        return
      }
      if (event.key === "Enter") {
        event.preventDefault()
        flatItems[activeIndex]?.run()
      }
    },
    [flatItems, activeIndex, closePalette],
  )

  return {
    open,
    openPalette,
    closePalette,
    query,
    setQuery: (value: string) => {
      setQuery(value)
      setActiveIndex(0)
    },
    groups,
    activeIndex,
    setActiveIndex,
    totalCount: flatItems.length,
    onKeyDown,
  }
}
