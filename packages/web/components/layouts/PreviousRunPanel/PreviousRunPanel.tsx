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
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"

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

function ResultItem({ row }: { row: PreviousRunPanelRow }) {
  return (
    <li className="flex items-start gap-2 py-1.5 text-xs">
      {row.succeeded ? (
        <CheckCircle2Icon
          className="mt-px size-3.5 flex-none text-success"
          aria-label="成功"
        />
      ) : (
        <XCircleIcon
          className="mt-px size-3.5 flex-none text-destructive"
          aria-label="失敗"
        />
      )}
      <span className="min-w-0 flex-1 truncate font-mono">
        {row.repository}
      </span>
      {row.succeeded ? (
        <span className="max-w-[50%] truncate text-muted-foreground">
          {row.artifactUrl === undefined ? (
            row.artifactName
          ) : (
            <a
              className="text-primary underline-offset-4 hover:underline"
              href={row.artifactUrl}
              target="_blank"
              rel="noreferrer"
            >
              {row.artifactName}
            </a>
          )}
        </span>
      ) : (
        <span
          className="max-w-[50%] truncate text-destructive"
          title={row.reason}
        >
          {row.reason}
        </span>
      )}
    </li>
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
    <Card className="gap-3 py-4 shadow-none">
      <CardHeader className="px-4">
        <CardTitle className="flex items-center gap-2 text-sm">
          <HistoryIcon className="size-4" aria-hidden="true" />
          前回の実行
        </CardTitle>
        {previousRun.status === "available" && (
          <CardDescription className="text-xs">
            {previousRun.startedAt.toLocaleString()}
          </CardDescription>
        )}
        <CardAction>
          <Button variant="outline" size="sm" onClick={exportHistory}>
            <DownloadIcon aria-hidden="true" />
            実行履歴を JSON で書き出す
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 px-4 text-sm">
        {previousRun.status === "available" ? (
          <>
            <p className="text-xs">
              対象 {previousRun.targetCount} 件 /{" "}
              <span className="text-success">
                成功 {previousRun.succeededCount} 件
              </span>{" "}
              /{" "}
              <span
                className={
                  previousRun.failedCount > 0 ? "text-destructive" : undefined
                }
              >
                失敗 {previousRun.failedCount} 件
              </span>
            </p>
            <Collapsible>
              <CollapsibleTrigger asChild>
                <Button
                  variant="link"
                  size="sm"
                  className="group h-auto px-0 text-xs"
                >
                  <ChevronRightIcon
                    className="transition-transform group-data-[state=open]:rotate-90"
                    aria-hidden="true"
                  />
                  リポジトリごとの結果を見る
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul className="mt-1 max-h-64 divide-y overflow-y-auto rounded-md border bg-background px-3">
                  {previousRun.rows.map((row) => (
                    <ResultItem key={row.repository} row={row} />
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          </>
        ) : (
          <p className="text-muted-foreground">
            直近30日以内にこの画面で実行した記録はありません。
          </p>
        )}
      </CardContent>
    </Card>
  )
}
