import {
  type BulkOutcome,
  changeRequestLabel,
  type RepositorySummary,
  repositoryPath,
} from "@git-bulk-maestro/core"
import { Loader2Icon, RotateCwIcon, XCircleIcon } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { PageHeader } from "../../layouts/PageHeader"
import { PreconditionNotice } from "../../layouts/PreconditionNotice"
import type { DashboardPageState } from "./hooks/useDashboardPage"

export interface PresentationalDashboardPageProps {
  state: DashboardPageState
}

function RepositoryRow({
  outcome,
}: {
  outcome: BulkOutcome<RepositorySummary>
}) {
  const path = repositoryPath(outcome.repository)

  if (outcome.status === "fulfilled") {
    return (
      <TableRow>
        <TableCell className="font-mono">{path}</TableCell>
        <TableCell className="font-mono text-muted-foreground">
          {outcome.value.defaultBranch}
        </TableCell>
        <TableCell className="text-right font-mono tabular-nums">
          {outcome.value.openChangeRequestCount}
        </TableCell>
      </TableRow>
    )
  }

  return (
    <TableRow>
      <TableCell className="font-mono">{path}</TableCell>
      <TableCell className="text-muted-foreground">-</TableCell>
      <TableCell
        className="max-w-xs truncate text-right text-destructive"
        title={outcome.reason}
      >
        取得失敗: {outcome.reason}
      </TableCell>
    </TableRow>
  )
}

function NamespaceBadge({ label }: { label: string }) {
  return (
    <Badge variant="outline" className="font-mono">
      {label}
    </Badge>
  )
}

// 状態ごとの本体を描き分ける。`DashboardPageState` の判別共用体を過不足なく
// 網羅することで、状態が増えたときに型エラーで気づけるようにする。
function DashboardBody({ state }: { state: DashboardPageState }) {
  switch (state.status) {
    case "connection-required":
    case "namespace-required":
      return <PreconditionNotice status={state.status} />
    case "loading":
      return (
        <div className="flex items-center gap-3">
          <NamespaceBadge label={state.namespace.label} />
          <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
            取得中…
          </span>
        </div>
      )
    case "error":
      return (
        <Alert variant="destructive" className="max-w-2xl">
          <XCircleIcon aria-hidden="true" />
          <AlertTitle>リポジトリ一覧の取得に失敗しました</AlertTitle>
          <AlertDescription>
            <p className="font-mono text-xs">{state.namespace.label}</p>
            <p>{state.message}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={state.onRetry}
            >
              <RotateCwIcon aria-hidden="true" />
              再試行
            </Button>
          </AlertDescription>
        </Alert>
      )
    case "empty":
      return (
        <div className="flex flex-wrap items-center gap-3">
          <NamespaceBadge label={state.namespace.label} />
          <Button variant="outline" size="sm" onClick={state.onResync}>
            <RotateCwIcon aria-hidden="true" />
            再同期
          </Button>
          <span className="text-sm text-muted-foreground">
            リポジトリがありません。
          </span>
        </div>
      )
    case "ready":
      return (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <NamespaceBadge label={state.namespace.label} />
            <Button variant="outline" size="sm" onClick={state.onResync}>
              <RotateCwIcon aria-hidden="true" />
              再同期
            </Button>
            <span className="ml-auto text-xs text-muted-foreground">
              成功: {state.report.succeeded} 件 / 失敗: {state.report.failed} 件
            </span>
          </div>
          <div className="rounded-md border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>リポジトリ</TableHead>
                  <TableHead>デフォルトブランチ</TableHead>
                  <TableHead className="text-right">
                    未対応の{changeRequestLabel(state.kind)}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {state.report.outcomes.map((outcome) => (
                  <RepositoryRow
                    key={repositoryPath(outcome.repository)}
                    outcome={outcome}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )
  }
}

export function PresentationalDashboardPage({
  state,
}: PresentationalDashboardPageProps) {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="ダッシュボード"
        lead="選択中 Namespace のリポジトリを一覧する。ページングとキャッシュは持たず、再同期のたびに全件を取得し直す。"
      />

      <DashboardBody state={state} />
    </div>
  )
}
