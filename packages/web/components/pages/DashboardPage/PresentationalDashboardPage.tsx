import {
  type BulkOutcome,
  changeRequestLabel,
  type RepositorySummary,
  repositoryPath,
} from "@git-bulk-maestro/core"
import {
  CircleAlertIcon,
  FolderGit2Icon,
  FolderOpenIcon,
  GitBranchIcon,
  Loader2Icon,
  RotateCwIcon,
} from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { PageHeader } from "../../layouts/PageHeader"
import { PreconditionNotice } from "../../layouts/PreconditionNotice"
import { RepositoryName } from "../../layouts/RepositoryName"
import type { DashboardPageState } from "./hooks/useDashboardPage"

export interface PresentationalDashboardPageProps {
  state: DashboardPageState
}

type ListState = Exclude<
  DashboardPageState,
  { status: "connection-required" | "namespace-required" }
>

function RepositoryRow({
  outcome,
}: {
  outcome: BulkOutcome<RepositorySummary>
}) {
  const path = repositoryPath(outcome.repository)

  return (
    <TableRow>
      <TableCell className="pl-4">
        <span className="flex items-center gap-2.5">
          <FolderGit2Icon
            className="size-4 flex-none text-muted-foreground max-sm:hidden"
            aria-hidden="true"
          />
          <span className="flex min-w-0 flex-col gap-0.5">
            <RepositoryName path={path} />
            {outcome.status === "fulfilled" && (
              <span className="font-mono text-xs text-muted-foreground sm:hidden">
                {outcome.value.defaultBranch}
              </span>
            )}
          </span>
        </span>
      </TableCell>
      {outcome.status === "fulfilled" ? (
        <>
          <TableCell className="max-sm:hidden">
            <span className="inline-flex items-center gap-1.5 rounded-md border bg-muted/50 px-1.5 py-0.5 font-mono text-xs">
              <GitBranchIcon
                className="size-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              {outcome.value.defaultBranch}
            </span>
          </TableCell>
          <TableCell className="pr-4 text-right tabular-nums">
            <span
              className={cn(
                outcome.value.openChangeRequestCount === 0
                  ? "text-muted-foreground"
                  : "font-medium",
              )}
            >
              {outcome.value.openChangeRequestCount}
            </span>
          </TableCell>
        </>
      ) : (
        <TableCell colSpan={2} className="max-w-0 pr-4">
          <span
            className="flex items-center justify-end gap-1.5 text-destructive"
            title={outcome.reason}
          >
            <CircleAlertIcon className="size-4 flex-none" aria-hidden="true" />
            <span className="truncate">取得失敗: {outcome.reason}</span>
          </span>
        </TableCell>
      )}
    </TableRow>
  )
}

function TableFrame({
  state,
  children,
}: {
  state: ListState
  children: ReactNode
}) {
  return (
    <section
      className="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-xs"
      aria-label="リポジトリの一覧"
    >
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-1/2 pl-4">リポジトリ</TableHead>
            <TableHead className="max-sm:hidden">デフォルトブランチ</TableHead>
            <TableHead className="pr-4 text-right">
              未対応の{changeRequestLabel(state.kind)}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
    </section>
  )
}

function ListSummary({ state }: { state: ListState }) {
  switch (state.status) {
    case "loading":
      return (
        <span className="flex items-center gap-1.5">
          <Loader2Icon className="size-3.5 animate-spin" aria-hidden="true" />
          取得中…
        </span>
      )
    case "ready":
      return (
        <>
          <span>
            <span className="font-medium text-foreground tabular-nums">
              {state.report.outcomes.length}
            </span>{" "}
            リポジトリ
          </span>
          {state.report.failed > 0 && (
            <span className="text-destructive tabular-nums">
              取得失敗 {state.report.failed} 件
            </span>
          )}
        </>
      )
    default:
      return null
  }
}

function DashboardBody({ state }: { state: DashboardPageState }) {
  switch (state.status) {
    case "connection-required":
    case "namespace-required":
      return <PreconditionNotice status={state.status} />
    default:
      return <DashboardList state={state} />
  }
}

// 状態ごとの本体を描き分ける。`DashboardPageState` の判別共用体を過不足なく
// 網羅することで、状態が増えたときに型エラーで気づけるようにする。
function DashboardList({ state }: { state: ListState }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="font-mono text-foreground">
          {state.namespace.label}
        </span>
        <ListSummary state={state} />
      </div>
      {(() => {
        switch (state.status) {
          case "loading":
            return (
              <TableFrame state={state}>
                {Array.from({ length: 8 }, (_, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: 並びが変わらない待ち表示の行
                  <TableRow key={index} className="hover:bg-transparent">
                    <TableCell className="pl-4">
                      <Skeleton className="h-4 w-56" />
                    </TableCell>
                    <TableCell className="max-sm:hidden">
                      <Skeleton className="h-5 w-20" />
                    </TableCell>
                    <TableCell className="pr-4">
                      <Skeleton className="ml-auto h-4 w-6" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableFrame>
            )
          case "error":
            return (
              <Empty className="border border-dashed py-14">
                <EmptyHeader>
                  <EmptyMedia
                    variant="icon"
                    className="bg-destructive/10 text-destructive"
                  >
                    <CircleAlertIcon aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>リポジトリ一覧の取得に失敗しました</EmptyTitle>
                  <EmptyDescription>{state.message}</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button variant="outline" size="sm" onClick={state.onRetry}>
                    <RotateCwIcon aria-hidden="true" />
                    再試行
                  </Button>
                </EmptyContent>
              </Empty>
            )
          case "empty":
            return (
              <Empty className="border border-dashed py-14">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <FolderOpenIcon aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>リポジトリがありません</EmptyTitle>
                  <EmptyDescription>
                    選択中の Namespace にリポジトリが見つかりませんでした。別の
                    Namespace を選ぶか、再同期してください。
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            )
          case "ready":
            return (
              <TableFrame state={state}>
                {state.report.outcomes.map((outcome) => (
                  <RepositoryRow
                    key={repositoryPath(outcome.repository)}
                    outcome={outcome}
                  />
                ))}
              </TableFrame>
            )
        }
      })()}
    </div>
  )
}

function ResyncButton({ state }: { state: DashboardPageState }) {
  switch (state.status) {
    case "ready":
    case "empty":
      return (
        <Button variant="outline" size="sm" onClick={state.onResync}>
          <RotateCwIcon aria-hidden="true" />
          再同期
        </Button>
      )
    case "loading":
      return (
        <Button variant="outline" size="sm" disabled>
          <Loader2Icon className="animate-spin" aria-hidden="true" />
          再同期
        </Button>
      )
    default:
      return null
  }
}

export function PresentationalDashboardPage({
  state,
}: PresentationalDashboardPageProps) {
  const resync = <ResyncButton state={state} />

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="ダッシュボード"
        lead="選択中の Namespace のリポジトリを一覧します。ページングとキャッシュは持たず、再同期のたびに全件を取得し直します。"
        actions={
          state.status === "connection-required" ||
          state.status === "namespace-required" ||
          state.status === "error"
            ? undefined
            : resync
        }
      />

      <DashboardBody state={state} />
    </div>
  )
}
