import {
  CheckCircle2Icon,
  RotateCwIcon,
  XCircleIcon,
  XIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import type {
  ExecutionProgressState,
  ExecutionResultRow,
} from "./hooks/useExecutionProgress"

export interface PresentationalExecutionProgressProps {
  state: ExecutionProgressState
}

function ResultRow({ row }: { row: ExecutionResultRow }) {
  return (
    <li className="flex items-start gap-2 py-1 text-xs">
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
      <span className="min-w-0 flex-1 truncate font-mono">{row.path}</span>
      {row.succeeded ? (
        <span className="max-w-[45%] truncate text-muted-foreground">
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
          className="max-w-[45%] truncate text-destructive"
          title={row.reason}
        >
          {row.reason}
        </span>
      )}
    </li>
  )
}

function RunningPanel({
  state,
}: {
  state: Extract<ExecutionProgressState, { status: "running" }>
}) {
  const percent =
    state.total === 0 ? 0 : Math.round((state.completed / state.total) * 100)

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">
          {state.operationLabel} を実行中
        </span>
        <span className="font-mono text-xs text-muted-foreground">
          {state.completed} / {state.total} 件
        </span>
      </div>
      <Progress value={percent} aria-label="進捗" />
      {state.failed > 0 && (
        <p className="text-xs text-destructive">
          失敗 {state.failed} 件(実行は続行中)
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        他の画面へ移動しても実行は続きます。タブを閉じる・再読み込みすると実行は中断され、
        途中経過は復元できません。
      </p>
    </>
  )
}

function FinishedPanel({
  state,
}: {
  state: Extract<ExecutionProgressState, { status: "finished" }>
}) {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">
          {state.operationLabel} が完了
        </span>
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={state.dismiss}
          aria-label="実行結果を閉じる"
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      <p className="text-xs">
        <span className="text-success">成功 {state.succeeded} 件</span>
        <span className="text-muted-foreground"> / </span>
        <span className={state.failed > 0 ? "text-destructive" : undefined}>
          失敗 {state.failed} 件
        </span>
      </p>
      <ul className="max-h-56 divide-y overflow-y-auto rounded-md border bg-muted px-2.5">
        {state.rows.map((row) => (
          <ResultRow key={row.path} row={row} />
        ))}
      </ul>
      {state.notice !== undefined && (
        <p className="text-xs text-muted-foreground">{state.notice}</p>
      )}
      {state.canRetryFailed && (
        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={state.retryFailed}>
            <RotateCwIcon aria-hidden="true" />
            失敗分のみ再実行({state.failed} 件)
          </Button>
        </div>
      )}
    </>
  )
}

export function PresentationalExecutionProgress({
  state,
}: PresentationalExecutionProgressProps) {
  if (state.status === "hidden") return null

  return (
    <section
      className="fixed inset-x-3 bottom-3 z-40 flex flex-col gap-2.5 rounded-lg border border-muted-foreground/60 bg-popover p-3.5 text-popover-foreground shadow-lg sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-96"
      aria-label="実行の進行状況"
      aria-live="polite"
    >
      {state.status === "running" ? (
        <RunningPanel state={state} />
      ) : (
        <FinishedPanel state={state} />
      )}
    </section>
  )
}
