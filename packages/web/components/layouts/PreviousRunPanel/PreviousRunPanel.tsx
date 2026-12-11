import { ChevronRightIcon, DownloadIcon, HistoryIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"

import type {
  PreviousRunResultRow,
  PreviousRunState,
} from "../../../features/writeOperation"
import { PreviousRunResultTable } from "../PreviousRunResultTable"

export type PreviousRunPanelRow = PreviousRunResultRow

export type PreviousRunPanelState = PreviousRunState

export interface PreviousRunPanelProps {
  previousRun: PreviousRunPanelState
  exportHistory: () => void
}

/**
 * 操作画面ごとの「前回の実行」(`docs/design-mock.md`「前回の実行」)。
 *
 * `ExecutionProgress`(画面の隅)が閉じられた後も、直近の実行が「いつ・何件成功/失敗したか」を
 * ここで確認できる。リポジトリごとの結果は開閉式にして、既定では畳んでおく。
 */
export function PreviousRunPanel({
  previousRun,
  exportHistory,
}: PreviousRunPanelProps) {
  return (
    <section
      className="rounded-xl border bg-card text-card-foreground"
      aria-labelledby="previous-run-title"
    >
      <Collapsible>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <h2
            id="previous-run-title"
            className="flex items-center gap-2 text-sm font-semibold"
          >
            <HistoryIcon
              className="size-4 text-muted-foreground"
              aria-hidden="true"
            />
            前回の実行
          </h2>
          {previousRun.status === "available" ? (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground tabular-nums">
              <time dateTime={previousRun.startedAt.toISOString()}>
                {previousRun.startedAt.toLocaleString("ja-JP")}
              </time>
              <span>対象 {previousRun.targetCount} 件</span>
              <span className="text-success">
                成功 {previousRun.succeededCount} 件
              </span>
              <span
                className={
                  previousRun.failedCount > 0 ? "text-destructive" : undefined
                }
              >
                失敗 {previousRun.failedCount} 件
              </span>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              直近30日以内にこの画面で実行した記録はありません。
            </p>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-1">
            {previousRun.status === "available" && (
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="sm" className="group">
                  <ChevronRightIcon
                    className="transition-transform duration-200 group-data-[state=open]:rotate-90"
                    aria-hidden="true"
                  />
                  リポジトリごとの結果
                </Button>
              </CollapsibleTrigger>
            )}
            <Button variant="ghost" size="sm" onClick={exportHistory}>
              <DownloadIcon aria-hidden="true" />
              実行履歴を JSON で書き出す
            </Button>
          </div>
        </div>
        {previousRun.status === "available" && (
          <CollapsibleContent className="border-t">
            <PreviousRunResultTable rows={previousRun.rows} />
          </CollapsibleContent>
        )}
      </Collapsible>
    </section>
  )
}
