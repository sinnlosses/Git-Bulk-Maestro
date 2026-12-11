import { ArrowRightIcon, TriangleAlertIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { ConfirmationDialogState } from "./hooks/useConfirmationDialog"

export interface PresentationalConfirmationDialogProps {
  state: ConfirmationDialogState
}

export function PresentationalConfirmationDialog({
  state,
}: PresentationalConfirmationDialogProps) {
  const { content } = state

  return (
    <Dialog
      open={state.open}
      onOpenChange={(open) => {
        if (!open) state.cancel()
      }}
    >
      {content !== undefined && (
        <DialogContent
          showCloseButton={false}
          className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
          onOpenAutoFocus={state.onOpenAutoFocus}
          onCloseAutoFocus={state.onCloseAutoFocus}
        >
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (state.matched) state.confirm()
            }}
          >
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-left">
                <TriangleAlertIcon
                  className="size-5 flex-none text-warning"
                  aria-hidden="true"
                />
                {content.operationLabel}を実行しますか
              </DialogTitle>
              <DialogDescription className="text-left">
                危険操作です。{content.caution}
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-2 rounded-md border bg-muted/40 p-3 text-sm">
              <p>
                <span className="font-semibold tabular-nums">
                  {content.count} 件
                </span>
                のリポジトリを変更します。
              </p>
              <ul className="flex flex-col gap-1">
                {content.changes.map((change) => (
                  <li
                    key={change.text}
                    className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[13px]"
                  >
                    <span className="break-all">{change.text}</span>
                    {content.changes.length > 1 && (
                      <span className="font-sans text-xs text-muted-foreground tabular-nums">
                        {change.count} 件
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col gap-2">
              <Label
                htmlFor="confirmation-phrase"
                className="block leading-loose"
              >
                実行するには{" "}
                <code className="rounded-md border bg-muted/60 px-1.5 py-0.5 font-mono text-[13px]">
                  {content.phrase}
                </code>{" "}
                と入力してください
              </Label>
              <Input
                id="confirmation-phrase"
                ref={state.inputRef}
                type="text"
                className="font-mono"
                value={state.typed}
                onChange={(event) => state.setTyped(event.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={state.cancel}>
                取り消す
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={!state.matched}
              >
                {content.count} 件に実行
                <ArrowRightIcon aria-hidden="true" />
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </Dialog>
  )
}
