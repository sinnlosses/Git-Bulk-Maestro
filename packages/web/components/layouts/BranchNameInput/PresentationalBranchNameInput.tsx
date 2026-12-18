import type * as React from "react"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import type { BranchNameInputView } from "./hooks/useBranchNameInput"

export interface PresentationalBranchNameInputProps
  extends Omit<
    React.ComponentProps<"input">,
    | "value"
    | "onChange"
    | "role"
    | "className"
    | "onKeyDown"
    | "onFocus"
    | "onBlur"
    | "onClick"
  > {
  /** 入力欄を包む枠の幅などの指定。 */
  className?: string
  value: string
  view: BranchNameInputView
}

export function PresentationalBranchNameInput({
  className,
  value,
  view,
  ...inputProps
}: PresentationalBranchNameInputProps) {
  const { suggestions } = view
  return (
    <div className={cn("relative w-full", className)}>
      <Input
        {...inputProps}
        type="text"
        className="font-mono"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={view.expanded}
        aria-controls={view.expanded ? view.listboxId : undefined}
        aria-activedescendant={view.activeOptionId}
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(event) => view.onChange(event.target.value)}
        onFocus={view.onFocus}
        onClick={view.onClick}
        onBlur={view.onBlur}
        onKeyDown={view.onKeyDown}
      />
      {view.expanded && suggestions !== undefined && (
        // 候補の選択で入力欄のフォーカスを外さないよう、押下を止める。
        // biome-ignore lint/a11y/noStaticElementInteractions: キーボード操作は入力欄の combobox が受け持つ
        <div
          className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md"
          onMouseDown={(event) => event.preventDefault()}
        >
          {suggestions.loading && (
            <div
              className="border-b px-3 py-1.5 text-xs text-muted-foreground tabular-nums"
              role="status"
            >
              取得中({suggestions.loadedCount} / {suggestions.totalCount})
            </div>
          )}
          <div
            id={view.listboxId}
            role="listbox"
            className="max-h-60 overflow-y-auto p-1"
          >
            {suggestions.items.map((item, index) => (
              // biome-ignore lint/a11y/useKeyWithClickEvents: キーボード操作は入力欄の combobox が受け持つ
              <div
                key={item.name}
                id={view.optionId(index)}
                role="option"
                tabIndex={-1}
                aria-selected={index === view.activeIndex}
                className="flex cursor-default items-center justify-between gap-3 rounded-sm px-2 py-1.5 text-[13px] data-[active=true]:bg-accent data-[active=true]:text-accent-foreground"
                data-active={index === view.activeIndex}
                onClick={() => view.select(item.name)}
              >
                <span className="min-w-0 font-mono break-all">{item.name}</span>
                <span
                  className={cn(
                    "shrink-0 tabular-nums",
                    item.inAll ? "text-muted-foreground" : "text-warning",
                  )}
                  title={
                    item.inAll
                      ? "選択中のすべてのリポジトリにあります"
                      : "一部のリポジトリにだけあります"
                  }
                >
                  {item.presentCount} / {suggestions.loadedCount}
                </span>
              </div>
            ))}
          </div>
          {suggestions.overflowCount > 0 && (
            <div className="border-t px-3 py-1.5 text-xs text-muted-foreground">
              ほか {suggestions.overflowCount} 件。入力して絞り込んでください
            </div>
          )}
        </div>
      )}
    </div>
  )
}
