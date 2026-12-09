"use client"

import {
  CheckCircle2Icon,
  ChevronRightIcon,
  DownloadIcon,
  HistoryIcon,
  XCircleIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export interface PreviousRunPanelRow {
  repository: string
  succeeded: boolean
  reason: string | undefined
  artifactName: string | undefined
  artifactUrl: string | undefined
}

export type PreviousRunPanelState =
  | { status: "none" }
  | {
      status: "available"
      startedAt: Date
      targetCount: number
      succeededCount: number
      failedCount: number
      rows: readonly PreviousRunPanelRow[]
    }

export interface PreviousRunPanelProps {
  previousRun: PreviousRunPanelState
  exportHistory: () => void
}

function ResultRow({ row }: { row: PreviousRunPanelRow }) {
  return (
    <TableRow>
      <TableCell className="font-mono text-[13px]">{row.repository}</TableCell>
      <TableCell>
        {row.succeeded ? (
          <span className="inline-flex items-center gap-1.5 text-success">
            <CheckCircle2Icon className="size-4" aria-hidden="true" />
            成功
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-destructive">
            <XCircleIcon className="size-4" aria-hidden="true" />
            失敗
          </span>
        )}
      </TableCell>
      <TableCell className="max-w-0 w-1/2">
        {row.succeeded ? (
          row.artifactUrl === undefined ? (
            <span className="font-mono text-[13px]">{row.artifactName}</span>
          ) : (
            <a
              className="font-mono text-[13px] underline decoration-border hover:decoration-foreground"
              href={row.artifactUrl}
              target="_blank"
              rel="noreferrer"
            >
              {row.artifactName}
            </a>
          )
        ) : (
          <span className="block truncate text-destructive" title={row.reason}>
            {row.reason}
          </span>
        )}
      </TableCell>
    </TableRow>
  )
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
          <div className="ml-auto flex items-center gap-1">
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
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">リポジトリ</TableHead>
                  <TableHead>結果</TableHead>
                  <TableHead>作成物 / 失敗の理由</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="[&_td:first-child]:pl-4">
                {previousRun.rows.map((row) => (
                  <ResultRow key={row.repository} row={row} />
                ))}
              </TableBody>
            </Table>
          </CollapsibleContent>
        )}
      </Collapsible>
    </section>
  )
}
