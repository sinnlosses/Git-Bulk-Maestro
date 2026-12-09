import { Skeleton } from "@/components/ui/skeleton"

export interface AppLoadingProps {
  label?: string
}

/** 画面切り替え中の待ち表示。`AppLayout` の Suspense フォールバック。 */
export function AppLoading({ label = "読み込み中…" }: AppLoadingProps) {
  return (
    <div
      className="mx-auto flex w-full max-w-6xl flex-col gap-6"
      role="status"
      aria-live="polite"
    >
      <span className="sr-only">{label}</span>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  )
}
