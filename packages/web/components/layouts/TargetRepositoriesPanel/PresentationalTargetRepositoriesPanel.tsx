import { Loader2Icon } from "lucide-react"
import {
  PanelBody,
  type RepositorySelectionPanelState,
} from "../RepositorySelectionPanel"

export interface PresentationalTargetRepositoriesPanelProps {
  state: RepositorySelectionPanelState
}

function Notice({ children }: { children: string }) {
  return <p className="px-4 pb-4 text-sm text-muted-foreground">{children}</p>
}

function PanelContent({ state }: PresentationalTargetRepositoriesPanelProps) {
  switch (state.status) {
    case "connection-required":
      return <Notice>接続設定が必要です</Notice>
    case "loading":
      return (
        <p className="flex items-center gap-2 px-4 pb-4 text-sm text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
          {state.label}を取得中…
        </p>
      )
    case "empty":
      return <Notice>{`${state.label}がありません`}</Notice>
    case "error":
      return (
        <Notice>{`${state.label}の取得に失敗しました: ${state.message}`}</Notice>
      )
    case "ready":
      return <PanelBody state={state} hideSummary />
  }
}

/** 本文の右に常に出る、一括操作の対象リポジトリの固定パネル。`lg` 未満では出さない。 */
export function PresentationalTargetRepositoriesPanel({
  state,
}: PresentationalTargetRepositoriesPanelProps) {
  const counts = state.status === "ready" ? state.counts : undefined

  return (
    <aside
      aria-label="対象リポジトリ"
      className="hidden flex-col gap-3 rounded-xl border bg-card py-4 lg:sticky lg:top-16 lg:flex lg:max-h-[calc(100dvh-5rem)]"
    >
      <div className="flex items-center justify-between px-4">
        <h2 className="text-sm font-medium">対象リポジトリ</h2>
        {counts !== undefined && (
          <span className="text-sm tabular-nums">
            <span className="font-semibold">{counts.selected}</span>
            <span className="text-muted-foreground"> / {counts.total} 件</span>
          </span>
        )}
      </div>
      <PanelContent state={state} />
    </aside>
  )
}
