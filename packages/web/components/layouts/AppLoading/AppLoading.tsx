import { Loader2Icon } from "lucide-react"

export interface AppLoadingProps {
  label?: string
}

/** 画面切り替え中の待ち表示。`AppLayout` の Suspense フォールバック。 */
export function AppLoading({ label = "読み込み中…" }: AppLoadingProps) {
  return (
    <div
      className="flex items-center gap-2 py-3 text-sm text-muted-foreground"
      role="status"
      aria-live="polite"
    >
      <Loader2Icon
        className="size-4 animate-spin motion-reduce:animate-[spin_2.4s_linear_infinite]"
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  )
}
