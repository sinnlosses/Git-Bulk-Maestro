"use client"

import { InfoIcon } from "lucide-react"
import { type ReactNode, useEffect, useRef, useState } from "react"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { cn } from "@/lib/utils"

export interface InfoHintProps {
  /** 印の `aria-label`。何についての説明かを言う(例: 「Namespace の切替について」)。 */
  label: string
  /** 文言からは分からない前提・副作用・制約。 */
  children: ReactNode
  className?: string
}

const CLOSE_DELAY_MS = 120

/**
 * 対象の語のすぐ横に置く、説明を出す小さい印。
 *
 * マウスのホバーとキーボードのフォーカスで開き、タッチ端末ではタップで開閉する
 * (ホバーが無いので Tooltip でなく Popover の上に組む)。
 */
export function InfoHint({ label, children, className }: InfoHintProps) {
  const [open, setOpen] = useState(false)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  )
  const lastPointer = useRef<string>("")

  const cancelClose = () => clearTimeout(closeTimer.current)
  const scheduleClose = () => {
    cancelClose()
    closeTimer.current = setTimeout(() => setOpen(false), CLOSE_DELAY_MS)
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: 外す時にタイマーだけ止める
  useEffect(() => cancelClose, [])

  const hoverOpen = (event: { pointerType: string }) => {
    if (event.pointerType !== "mouse") return
    cancelClose()
    setOpen(true)
  }
  const hoverClose = (event: { pointerType: string }) => {
    if (event.pointerType !== "mouse") return
    scheduleClose()
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={cn(
            "inline-flex size-5 flex-none items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
            className,
          )}
          onPointerDown={(event) => {
            lastPointer.current = event.pointerType
          }}
          onPointerEnter={hoverOpen}
          onPointerLeave={hoverClose}
          onFocus={(event) => {
            if (event.currentTarget.matches(":focus-visible")) setOpen(true)
          }}
          onClick={(event) => {
            // ホバーで開いたあとのクリックで閉じない(タッチではそのまま開閉する)。
            if (lastPointer.current === "mouse") event.preventDefault()
          }}
        >
          <InfoIcon className="size-3.5" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto max-w-xs px-3 py-2 text-xs leading-relaxed"
        onPointerEnter={hoverOpen}
        onPointerLeave={hoverClose}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {children}
      </PopoverContent>
    </Popover>
  )
}
