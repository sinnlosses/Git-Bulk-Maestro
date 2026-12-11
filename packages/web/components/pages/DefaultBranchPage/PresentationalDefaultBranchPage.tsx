import type {
  BulkOutcome,
  DefaultBranchPreviewRow,
} from "@git-bulk-maestro/core"
import {
  describeDefaultBranchPrecheck,
  isDefaultBranchTarget,
  repositoryPath,
} from "@git-bulk-maestro/core"
import { ArrowRightIcon, Loader2Icon, ReplaceIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import type { RowRunStatus } from "../../../features/execution"
import { ExecuteBar } from "../../layouts/ExecuteBar"
import { PageHeader } from "../../layouts/PageHeader"
import { PreconditionNotice } from "../../layouts/PreconditionNotice"
import { type PreviewCounts, PreviewPanel } from "../../layouts/PreviewPanel"
import { PreviewPlaceholder } from "../../layouts/PreviewPlaceholder"
import {
  ExcludedNote,
  interleaveUnread,
  OutsideRows,
  SelectionBlockedNote,
  UnreadRow,
} from "../../layouts/PreviewSelection"
import { PreviousRunPanel } from "../../layouts/PreviousRunPanel"
import { RepositoryName } from "../../layouts/RepositoryName"
import {
  RowStatus,
  type RowStatusProps,
  rowStatusOfRun,
} from "../../layouts/RowStatus"
import {
  DEFAULT_BRANCH_OPERATION_LABEL,
  type DefaultBranchPageState,
} from "./hooks/useDefaultBranchPage"

export interface PresentationalDefaultBranchPageProps {
  state: DefaultBranchPageState
}

type ReadyState = Extract<DefaultBranchPageState, { status: "ready" }>

// 既にデフォルトブランチなのは誤りではなく「変えなくてよい」状態なので赤くしない。
function precheckSeverity(
  row: DefaultBranchPreviewRow,
): NonNullable<RowStatusProps["severity"]> {
  switch (row.precheck.status) {
    case "already-default":
      return "info"
    case "clear":
    case "missing-branch":
      return "error"
  }
}

function PreviewRow({
  outcome,
  runStatus,
}: {
  outcome: BulkOutcome<DefaultBranchPreviewRow>
  runStatus: RowRunStatus | undefined
}) {
  const path = repositoryPath(outcome.repository)

  if (outcome.status === "rejected") {
    return (
      <TableRow>
        <TableCell className="pl-4 max-sm:whitespace-normal">
          <span className="flex flex-col gap-1">
            <RepositoryName path={path} />
            <span className="sm:hidden">
              <RowStatus tone="failed" reason={outcome.reason} />
            </span>
          </span>
        </TableCell>
        <TableCell className="text-muted-foreground">-</TableCell>
        <TableCell className="max-w-0 max-sm:hidden">
          <RowStatus tone="failed" reason={outcome.reason} />
        </TableCell>
      </TableRow>
    )
  }

  const row = outcome.value
  const target = isDefaultBranchTarget(row.precheck)
  const status: RowStatusProps =
    runStatus !== undefined
      ? rowStatusOfRun(runStatus)
      : {
          tone: target ? "target" : "excluded",
          reason:
            row.precheck.status === "clear"
              ? undefined
              : describeDefaultBranchPrecheck(row.precheck),
          severity: precheckSeverity(row),
        }

  return (
    <TableRow className={cn(!target && "text-muted-foreground")}>
      <TableCell className="pl-4 max-sm:whitespace-normal">
        {/* 狭い画面では状態の列を畳み、リポジトリ名の下に重ねる。 */}
        <span className="flex flex-col gap-1">
          <span className={cn(target && "text-foreground")}>
            <RepositoryName path={path} />
          </span>
          <span className="sm:hidden">
            <RowStatus {...status} />
          </span>
        </span>
      </TableCell>
      <TableCell className="font-mono text-[13px] max-sm:whitespace-normal max-sm:break-all">
        <span className="inline-flex flex-wrap items-center gap-x-1.5">
          <span>{row.current}</span>
          <ArrowRightIcon
            className="size-3.5 flex-none text-muted-foreground"
            aria-hidden="true"
          />
          <span
            className={cn(
              "inline-flex items-center rounded-md px-1.5 py-0.5",
              target
                ? "bg-success/10 font-medium text-success"
                : "text-muted-foreground",
            )}
          >
            {row.branch}
          </span>
        </span>
      </TableCell>
      <TableCell className="max-w-0 max-sm:hidden">
        <RowStatus {...status} />
      </TableCell>
    </TableRow>
  )
}

function countPreview(
  outcomes: readonly BulkOutcome<DefaultBranchPreviewRow>[],
): PreviewCounts {
  const counts = { target: 0, excluded: 0, failed: 0 }
  for (const outcome of outcomes) {
    if (outcome.status === "rejected") counts.failed += 1
    else if (isDefaultBranchTarget(outcome.value.precheck)) counts.target += 1
    else counts.excluded += 1
  }
  return counts
}

// 実行を始めると、確認のダイアログ(`ConfirmationDialog`)を経て、一覧の「状態」列が行ごとに
// 処理中→結果へ移る。終わった後の件数と失敗分の再実行は、画面の隅の `ExecutionProgress` が担当する。
function PreviewSection({ state }: { state: ReadyState }) {
  const { preview } = state

  switch (preview.status) {
    case "idle":
      return (
        <PreviewPanel>
          <PreviewPlaceholder
            status="idle"
            subject="デフォルトブランチの変更内容"
          />
        </PreviewPanel>
      )
    case "loading":
      return (
        <PreviewPanel>
          <PreviewPlaceholder status="loading" />
        </PreviewPanel>
      )
    case "error":
      return (
        <PreviewPanel>
          <PreviewPlaceholder
            status="error"
            message={preview.message}
            onRetry={state.buildPreview}
          />
        </PreviewPanel>
      )
    case "empty":
      return (
        <PreviewPanel>
          <PreviewPlaceholder status="empty" />
        </PreviewPanel>
      )
    case "ready":
      return (
        <PreviewPanel
          summary={{
            counts: {
              ...countPreview(preview.report.outcomes),
              outside: state.selection.outside.length,
            },
            fixedAt: preview.now,
          }}
          onRebuild={state.buildPreview}
          staleNotice={state.selection.changeNotice}
          footer={
            <ExecuteBar
              description={
                <>
                  <strong className="font-semibold">
                    {state.namespace.label}
                  </strong>{" "}
                  の選択{" "}
                  <span className="tabular-nums">
                    {state.selection.selectedCount} 件
                  </span>
                  のうち{" "}
                  <strong className="font-semibold tabular-nums">
                    {state.targetCount} 件
                  </strong>
                  のデフォルトブランチを{" "}
                  <code className="font-mono text-[13px]">
                    {preview.branch}
                  </code>{" "}
                  に変更します。実行の直前に確認を求めます。
                  <ExcludedNote
                    outside={state.selection.outside.length}
                    excluded={countPreview(preview.report.outcomes).excluded}
                    verb="変更しません"
                  />
                </>
              }
              notice={state.executeNotice}
              label={`${state.targetCount} 件のデフォルトブランチを変更`}
              icon={ReplaceIcon}
              disabled={!state.canExecute}
              onExecute={state.execute}
              progress={state.runProgress}
            />
          }
        >
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[30%] pl-4">リポジトリ</TableHead>
                <TableHead className="w-[30%]">現在 → 新しい名前</TableHead>
                <TableHead className="max-sm:hidden">事前チェック</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {interleaveUnread(
                preview.report.outcomes,
                (outcome) => repositoryPath(outcome.repository),
                state.selection.change?.added ?? [],
                state.selection.listOrder,
              ).map((item) =>
                item.kind === "unread" ? (
                  <UnreadRow
                    key={item.path}
                    path={item.path}
                    valueColumns={[{ hiddenOnNarrow: false }]}
                  />
                ) : (
                  <PreviewRow
                    key={repositoryPath(item.outcome.repository)}
                    outcome={item.outcome}
                    runStatus={
                      state.rowRunStatuses[
                        repositoryPath(item.outcome.repository)
                      ]
                    }
                  />
                ),
              )}
              <OutsideRows
                repositories={state.selection.outside}
                columnCount={3}
              />
            </TableBody>
          </Table>
        </PreviewPanel>
      )
  }
}

function DefaultBranchForm({ state }: { state: ReadyState }) {
  const loading = state.preview.status === "loading"

  return (
    <form
      className="rounded-xl border bg-card text-card-foreground"
      aria-label="デフォルトブランチの条件"
      onSubmit={(event) => {
        event.preventDefault()
        if (state.canBuildPreview) state.buildPreview()
      }}
    >
      <div className="flex flex-col gap-2.5 p-4 md:p-5">
        <Label htmlFor="default-branch-name">新しいデフォルトブランチ</Label>
        <Input
          id="default-branch-name"
          type="text"
          className="max-w-80 font-mono"
          value={state.branch}
          onChange={(event) => state.setBranch(event.target.value)}
          placeholder="例: main"
          autoComplete="off"
          spellCheck={false}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t px-4 py-3 md:px-5">
        <p className="text-xs text-muted-foreground">
          事前チェックは「既にデフォルトブランチである」と「ブランチが無い」だけです。書き込み権限は実行時に判明します。
        </p>
        {state.selection.blockedReason !== undefined && (
          <SelectionBlockedNote reason={state.selection.blockedReason} />
        )}
        <Button
          type="submit"
          variant={state.preview.status === "ready" ? "outline" : "default"}
          className="ml-auto"
          disabled={!state.canBuildPreview}
        >
          {loading && (
            <Loader2Icon className="animate-spin" aria-hidden="true" />
          )}
          {loading ? "取得中…" : "プレビューを作成"}
        </Button>
      </div>
    </form>
  )
}

function DefaultBranchBody({ state }: { state: DefaultBranchPageState }) {
  switch (state.status) {
    case "connection-required":
    case "namespace-required":
      return <PreconditionNotice status={state.status} />
    case "ready":
      return (
        <>
          <DefaultBranchForm state={state} />
          <PreviewSection state={state} />
          <PreviousRunPanel
            previousRun={state.previousRun}
            exportHistory={state.exportHistory}
          />
        </>
      )
  }
}

export function PresentationalDefaultBranchPage({
  state,
}: PresentationalDefaultBranchPageProps) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title={DEFAULT_BRANCH_OPERATION_LABEL}
        lead="選択中の Namespace のリポジトリのデフォルトブランチを、一括で別のブランチに切り替えます。オープン中の変更リクエストのターゲット、CI の設定、クローン済みのローカル環境に影響する危険操作で、実行の直前に確認を求めます。"
      />

      <DefaultBranchBody state={state} />
    </div>
  )
}
