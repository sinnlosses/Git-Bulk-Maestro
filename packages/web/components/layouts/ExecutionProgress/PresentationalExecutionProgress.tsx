import {
  CheckCircle2Icon,
  ChevronRightIcon,
  Loader2Icon,
  RotateCwIcon,
  XCircleIcon,
  XIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Progress } from "@/components/ui/progress"
import type {
  ExecutionProgressState,
  ExecutionResultRow,
} from "./hooks/useExecutionProgress"

export interface PresentationalExecutionProgressProps {
  state: ExecutionProgressState
}

function ResultRow({ row }: { row: ExecutionResultRow }) {
  if (!row.succeeded) {
    return (
      <li className="flex items-start gap-2 px-3 py-1.5 text-xs">
        <XCircleIcon
          className="mt-px size-3.5 flex-none text-destructive"
          aria-label="失敗"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate font-mono">{row.path}</span>
          <span className="text-destructive">{row.reason}</span>
        </span>
      </li>
    )
  }

  return (
    <li className="flex items-center gap-2 px-3 py-1.5 text-xs">
      <CheckCircle2Icon
        className="size-3.5 flex-none text-success"
        aria-label="成功"
      />
      <span className="min-w-0 flex-1 truncate font-mono">{row.path}</span>
      <span className="max-w-[45%] truncate font-mono text-muted-foreground">
        {row.artifactUrl === undefined ? (
          row.artifactName
        ) : (
          <a
            className="underline decoration-border hover:text-foreground hover:decoration-foreground"
            href={row.artifactUrl}
            target="_blank"
            rel="noreferrer"
          >
            {row.artifactName}
          </a>
        )}
      </span>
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
      <div className="flex items-center gap-2">
        <Loader2Icon
          className="size-4 flex-none animate-spin text-primary motion-reduce:animate-none"
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">
          {state.operationLabel}を実行中
        </span>
        <span className="text-sm text-muted-foreground tabular-nums">
          <span className="font-semibold text-foreground">
            {state.completed}
          </span>{" "}
          / {state.total} 件
        </span>
      </div>
      <Progress value={percent} aria-label="進捗" className="h-1.5" />
      {state.failed > 0 && (
        <p className="text-xs text-destructive">
          失敗 {state.failed} 件(実行は続行中)
        </p>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        {
          "他の画面へ移動しても実行は続きます。タブを閉じる・再読み込みすると実行は中断され、途中経過は復元できません。"
        }
      </p>
    </>
  )
}

function FinishedPanel({
  state,
}: {
  state: Extract<ExecutionProgressState, { status: "finished" }>
}) {
  const allSucceeded = state.failed === 0

  return (
    <>
      <div className="flex items-center gap-2">
        {allSucceeded ? (
          <CheckCircle2Icon
            className="size-4 flex-none text-success"
            aria-hidden="true"
          />
        ) : (
          <XCircleIcon
            className="size-4 flex-none text-destructive"
            aria-hidden="true"
          />
        )}
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">
          {state.operationLabel}が完了
        </span>
        <span className="flex flex-none gap-3 text-sm tabular-nums">
          <span className="text-success">成功 {state.succeeded} 件</span>
          <span
            className={
              state.failed > 0 ? "text-destructive" : "text-muted-foreground"
            }
          >
            失敗 {state.failed} 件
          </span>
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
      {/* 操作の画面にいる間は一覧の行が結果を出すので、ここは畳んで件数だけにする。 */}
      <Collapsible
        key={String(state.onOperationPage)}
        defaultOpen={!state.onOperationPage}
        className="flex flex-col gap-2"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="group/results -ml-2 text-muted-foreground"
            >
              <ChevronRightIcon
                className="transition-transform duration-200 group-data-[state=open]/results:rotate-90 motion-reduce:transition-none"
                aria-hidden="true"
              />
              リポジトリごとの結果
            </Button>
          </CollapsibleTrigger>
          {state.canRetryFailed && (
            <Button
              variant="outline"
              size="sm"
              className="ml-auto"
              onClick={state.retryFailed}
            >
              <RotateCwIcon aria-hidden="true" />
              失敗分のみ再実行({state.failed} 件)
            </Button>
          )}
        </div>
        <CollapsibleContent>
          <ul className="max-h-56 divide-y overflow-y-auto rounded-md border bg-background">
            {state.rows.map((row) => (
              <ResultRow key={row.path} row={row} />
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
      {state.notice !== undefined && (
        <p className="text-xs text-warning">{state.notice}</p>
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
      className="sticky bottom-3 z-40 mx-3 mb-3 flex flex-col gap-3 rounded-xl border bg-popover p-4 text-popover-foreground shadow-[0_12px_32px_-8px_rgb(0_0_0/0.35),0_2px_6px_-2px_rgb(0_0_0/0.2)] animate-in fade-in slide-in-from-bottom-2 duration-200 sm:fixed sm:m-0 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[26rem] sm:[body:has([data-execute-bar])_&]:bottom-24 sm:[body:has([data-run-progress])_&]:hidden"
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
