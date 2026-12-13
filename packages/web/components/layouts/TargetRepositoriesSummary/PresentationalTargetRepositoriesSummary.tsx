import { FolderIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  NamespaceListNotice,
  PanelBody,
  type RepositorySelectionPanelState,
} from "../RepositorySelectionPanel"

export interface PresentationalTargetRepositoriesSummaryProps {
  state: RepositorySelectionPanelState
}

type ReadyState = Extract<RepositorySelectionPanelState, { status: "ready" }>

function ReadySummary({ state }: { state: ReadyState }) {
  const close = () => state.onOpenChange(false)

  return (
    <Sheet open={state.open} onOpenChange={state.onOpenChange}>
      <FolderIcon
        className="size-4 flex-none text-muted-foreground"
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 truncate font-mono text-[13px]">
        {state.namespace?.label ?? "未選択"}
      </span>
      {state.counts !== undefined && (
        <span className="flex-none text-sm tabular-nums">
          <span className="font-semibold">{state.counts.selected}</span>
          <span className="text-muted-foreground">
            {" "}
            / {state.counts.total} 件
          </span>
        </span>
      )}
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" className="flex-none">
          選択を変更
        </Button>
      </SheetTrigger>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="max-h-[85dvh] gap-0 rounded-t-xl pt-2"
      >
        <SheetHeader className="gap-0 px-4 pt-3 pb-2">
          <SheetTitle>リポジトリの選択</SheetTitle>
          <SheetDescription className="sr-only">
            一括操作の対象にするリポジトリを選びます
          </SheetDescription>
        </SheetHeader>
        <PanelBody state={state} onDone={close} />
      </SheetContent>
    </Sheet>
  )
}

/** `lg` 未満で、本文の頭に出す対象リポジトリの要約。選択はここから開くシートで変える。 */
export function PresentationalTargetRepositoriesSummary({
  state,
}: PresentationalTargetRepositoriesSummaryProps) {
  if (state.status === "connection-required") return null

  return (
    <section
      aria-label="対象リポジトリの要約"
      className="flex min-w-0 items-center gap-3 rounded-xl border bg-card px-3 py-2 lg:hidden"
    >
      {state.status === "ready" ? (
        <ReadySummary state={state} />
      ) : (
        <NamespaceListNotice state={state} />
      )}
    </section>
  )
}
