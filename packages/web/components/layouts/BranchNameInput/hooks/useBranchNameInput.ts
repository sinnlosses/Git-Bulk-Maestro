"use client"

import { type KeyboardEvent, useEffect, useId, useState } from "react"
import { useBranchLists } from "../../../../features/branchList"
import { useCurrentList } from "../../../../features/currentState"
import {
  type BranchSuggestions,
  suggestBranchNames,
} from "./suggestBranchNames"

export interface UseBranchNameInputOptions {
  value: string
  onValueChange: (value: string) => void
}

export interface BranchNameInputView {
  listboxId: string
  /** 候補の一覧を出している。 */
  expanded: boolean
  activeOptionId: string | undefined
  optionId: (index: number) => string
  activeIndex: number
  suggestions: BranchSuggestions | undefined
  select: (name: string) => void
  onFocus: () => void
  onClick: () => void
  onBlur: () => void
  onChange: (value: string) => void
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
}

export function useBranchNameInput({
  value,
  onValueChange,
}: UseBranchNameInputOptions): BranchNameInputView {
  const currentList = useCurrentList({ withExtras: false })
  const source = useBranchLists(currentList?.rows)

  const baseId = useId()
  const listboxId = `${baseId}-listbox`
  const optionId = (index: number) => `${baseId}-option-${index}`

  const [open, setOpen] = useState(false)
  const [rawActiveIndex, setActiveIndex] = useState(-1)

  const suggestions =
    source === undefined ? undefined : suggestBranchNames(source, value)
  const itemCount = suggestions?.items.length ?? 0
  const hasContent =
    suggestions !== undefined &&
    (itemCount > 0 || suggestions.loading || suggestions.overflowCount > 0)
  const expanded = open && hasContent
  const activeIndex =
    expanded && rawActiveIndex < itemCount ? rawActiveIndex : -1

  useEffect(() => {
    if (activeIndex < 0) return
    document
      .getElementById(`${baseId}-option-${activeIndex}`)
      ?.scrollIntoView({ block: "nearest" })
  }, [activeIndex, baseId])

  const select = (name: string) => {
    onValueChange(name)
    setOpen(false)
    setActiveIndex(-1)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // 変換確定の Enter は、候補の確定にもフォームの送信にも使わない。
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      if (event.key === "Enter") event.preventDefault()
      return
    }
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        if (itemCount === 0) return
        event.preventDefault()
        if (!expanded) {
          setOpen(true)
          return
        }
        const step = event.key === "ArrowDown" ? 1 : -1
        // 「選んでいない」を先頭に挟んで巡回する(位置は -1 から itemCount - 1)。
        const slots = itemCount + 1
        setActiveIndex(((activeIndex + 1 + step + slots) % slots) - 1)
        return
      }
      case "Enter": {
        const item = suggestions?.items[activeIndex]
        if (item === undefined) return
        event.preventDefault()
        select(item.name)
        return
      }
      case "Escape": {
        if (!expanded) return
        event.preventDefault()
        event.stopPropagation()
        setOpen(false)
        setActiveIndex(-1)
        return
      }
    }
  }

  return {
    listboxId,
    expanded,
    activeOptionId: activeIndex >= 0 ? optionId(activeIndex) : undefined,
    optionId,
    activeIndex,
    suggestions,
    select,
    onFocus: () => setOpen(true),
    onClick: () => setOpen(true),
    onBlur: () => {
      setOpen(false)
      setActiveIndex(-1)
    },
    onChange: (next) => {
      onValueChange(next)
      setOpen(true)
      setActiveIndex(-1)
    },
    onKeyDown,
  }
}
