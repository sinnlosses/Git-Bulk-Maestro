import { ChevronsUpDownIcon, FolderIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  NamespaceListNotice,
  NamespaceView,
  type RepositorySelectionPanelState,
} from "../../../../layouts/RepositorySelectionPanel"

export interface PresentationalNamespaceSwitchProps {
  state: RepositorySelectionPanelState
}

function SwitchContent({ state }: PresentationalNamespaceSwitchProps) {
  switch (state.status) {
    case "connection-required":
      return null
    case "loading":
    case "empty":
    case "error":
      return <NamespaceListNotice state={state} />
    case "ready":
      return (
        <Popover
          open={state.view === "namespaces"}
          onOpenChange={(open) =>
            state.onChangeView(open ? "namespaces" : "repositories")
          }
        >
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="h-8 max-w-64 justify-between gap-2 font-mono text-[13px] font-normal"
              aria-label={`${state.label}を切り替える`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <FolderIcon
                  className="size-4 flex-none text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="truncate">
                  {state.namespace?.label ?? "選択してください"}
                </span>
              </span>
              <ChevronsUpDownIcon
                className="size-4 flex-none text-muted-foreground"
                aria-hidden="true"
              />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="flex max-h-[min(40rem,calc(100dvh-4rem))] w-[26rem] max-w-[calc(100vw-2rem)] flex-col gap-0 p-3"
            aria-label={`${state.label}の切り替え`}
          >
            <NamespaceView state={state} />
          </PopoverContent>
        </Popover>
      )
  }
}

/** ダッシュボードの見出しの右に置く、Namespace の切替。 */
export function PresentationalNamespaceSwitch({
  state,
}: PresentationalNamespaceSwitchProps) {
  return (
    <fieldset
      aria-label={
        state.status === "connection-required" ? undefined : state.label
      }
      className="m-0 flex min-w-0 items-center border-0 p-0"
    >
      <SwitchContent state={state} />
    </fieldset>
  )
}
