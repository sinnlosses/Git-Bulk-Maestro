import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/** ピルの色の種類。状態の部品が、自分の状態をどれかに対応づける。 */
export type StatusPillTone =
  | "success"
  | "warning"
  | "danger"
  | "muted"
  | "active"
  | "outline"

const PILL: Readonly<Record<StatusPillTone, string>> = {
  success: "bg-success/12 text-success",
  warning: "bg-warning/12 text-warning",
  danger: "bg-destructive/12 text-destructive",
  muted: "bg-muted text-muted-foreground",
  active: "bg-primary/12 text-foreground",
  outline: "border text-muted-foreground",
}

const DOT: Readonly<Record<StatusPillTone, string>> = {
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
  muted: "bg-muted-foreground/70",
  active: "bg-primary animate-pulse motion-reduce:animate-none",
  outline: "border border-muted-foreground bg-transparent",
}

export interface StatusPillProps {
  tone: StatusPillTone
  label: string
  className?: string | undefined
}

/** 状態のピル。形と色の対応はここだけが持つ。 */
export function StatusPill({ tone, label, className }: StatusPillProps) {
  return (
    <span
      className={cn(
        "inline-flex h-5 flex-none items-center gap-1.5 rounded-full px-2 text-xs font-medium whitespace-nowrap transition-colors duration-200 motion-reduce:transition-none",
        PILL[tone],
        className,
      )}
    >
      <span
        className={cn(
          "size-1.5 flex-none rounded-full transition-colors duration-200 motion-reduce:transition-none",
          DOT[tone],
        )}
        aria-hidden="true"
      />
      {label}
    </span>
  )
}

export interface StatusWithNoteProps {
  pill: ReactNode
  /** ピルの外の理由の文。色・折り返し・中身は呼び出し側が決める。 */
  note?: ReactNode
}

/** ピルと理由の文を並べる枠。広い画面ではピルの右、狭い画面では下に置く。 */
export function StatusWithNote({ pill, note }: StatusWithNoteProps) {
  return (
    <span className="flex min-w-0 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2.5">
      {pill}
      {note}
    </span>
  )
}
