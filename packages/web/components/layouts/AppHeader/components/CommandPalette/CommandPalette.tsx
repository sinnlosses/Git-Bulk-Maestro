"use client"

import { CornerDownLeftIcon } from "lucide-react"
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import type { UseCommandPaletteResult } from "./hooks/useCommandPalette"

export interface CommandPaletteProps {
  palette: UseCommandPaletteResult
}

/**
 * 候補の絞り込みと ↑↓ / ↵ の操作は cmdk に任せる。ここは `groups` を描くだけ。
 */
export function CommandPalette({ palette }: CommandPaletteProps) {
  const { open, setOpen, groups } = palette

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="コマンドパレット"
      description="画面・操作を検索して開く"
    >
      <CommandInput placeholder="画面・操作を検索…" />
      <CommandList>
        <CommandEmpty>一致する項目はありません</CommandEmpty>
        {groups.map((group) => (
          <CommandGroup key={group.label} heading={group.label}>
            {group.items.map((item) => {
              const Icon = item.icon
              return (
                <CommandItem
                  key={item.key}
                  value={`${item.title} ${item.meta}`}
                  onSelect={item.run}
                >
                  <Icon aria-hidden="true" />
                  <span>{item.title}</span>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {item.meta}
                  </span>
                  <CornerDownLeftIcon
                    className="text-muted-foreground opacity-0 in-data-[selected=true]:opacity-100"
                    aria-hidden="true"
                  />
                </CommandItem>
              )
            })}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  )
}
