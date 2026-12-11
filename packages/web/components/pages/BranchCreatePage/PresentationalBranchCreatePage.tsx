import type { BranchPreviewRow, BulkOutcome } from "@git-bulk-maestro/core"
import {
  describeBranchPrecheck,
  isBranchCreationTarget,
  repositoryPath,
} from "@git-bulk-maestro/core"
import { ArrowRightIcon, GitBranchIcon, Loader2Icon } from "lucide-react"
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
import {
  DATE_FORMAT_OPTIONS,
  DATETIME_FORMAT_OPTIONS,
  isDateFormat,
  isDateTimeFormat,
} from "../../../lib/patternFormats"
import { ExecuteBar } from "../../layouts/ExecuteBar"
import { NamePatternFields } from "../../layouts/NamePatternFields"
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
  BRANCH_CREATE_OPERATION_LABEL,
  type BranchCreatePageState,
  type BranchNameMode,
} from "./hooks/useBranchCreatePage"

export interface PresentationalBranchCreatePageProps {
  state: BranchCreatePageState
}

type ReadyState = Extract<BranchCreatePageState, { status: "ready" }>
type ReadyPreview = Extract<ReadyState["preview"], { status: "ready" }>

// `{next-*}` はタグを基準に採番するもので、ブランチ名では解決できない扱いにする
// (`docs/requirements.md`「ブランチ作成」)。
const PLACEHOLDERS = [
  { name: "{date}", description: "プレビュー作成時点の日付" },
  { name: "{datetime}", description: "プレビュー作成時点の日時" },
  { name: "{repo}", description: "リポジトリ名" },
  { name: "{namespace}", description: "Namespace のパス" },
] as const

function PreviewRow({
  outcome,
  preview,
  mode,
  individualValue,
  onChangeIndividualValue,
  runStatus,
}: {
  outcome: BulkOutcome<BranchPreviewRow>
  preview: ReadyPreview
  mode: BranchNameMode
  individualValue: string
  onChangeIndividualValue: (value: string) => void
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
  const target = isBranchCreationTarget(row.precheck)
  const individualPending =
    mode === "individual" &&
    individualValue.trim() !== (preview.individualSnapshot[path] ?? "").trim()
  const status: RowStatusProps =
    runStatus !== undefined
      ? rowStatusOfRun(runStatus)
      : individualPending
        ? {
            tone: "warning",
            reason: "入力がまだ事前チェックに反映されていません",
          }
        : {
            tone: target ? "target" : "excluded",
            reason:
              row.precheck.status === "clear"
                ? undefined
                : describeBranchPrecheck(row.precheck),
            // 個別入力で名前が決まらないのは未入力のときだけで、誤りではなく入力待ちなので赤くしない。
            severity:
              mode === "individual" &&
              row.precheck.status === "cannot-resolve-name"
                ? "info"
                : "error",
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
      <TableCell className="font-mono text-[13px]">
        {mode === "individual" ? (
          <Input
            className={cn(
              "h-8 min-w-32 font-mono text-[13px]",
              individualPending && "border-warning",
            )}
            type="text"
            value={individualValue}
            onChange={(event) => onChangeIndividualValue(event.target.value)}
            placeholder="ブランチ名を入力"
            aria-label={`${path} のブランチ名`}
            autoComplete="off"
            spellCheck={false}
          />
        ) : row.newBranchResolution.status === "resolved" ? (
          <span
            className={cn(
              "inline-flex items-center rounded-md px-1.5 py-0.5",
              target
                ? "bg-success/10 font-medium text-success"
                : "text-muted-foreground",
            )}
          >
            {row.newBranchResolution.value}
          </span>
        ) : (
          <span className="text-muted-foreground">-</span>
        )}
      </TableCell>
      <TableCell className="max-w-0 max-sm:hidden">
        <RowStatus {...status} />
      </TableCell>
    </TableRow>
  )
}

function countPreview(
  outcomes: readonly BulkOutcome<BranchPreviewRow>[],
): PreviewCounts {
  const counts = { target: 0, excluded: 0, failed: 0 }
  for (const outcome of outcomes) {
    if (outcome.status === "rejected") counts.failed += 1
    else if (isBranchCreationTarget(outcome.value.precheck)) counts.target += 1
    else counts.excluded += 1
  }
  return counts
}

// 実行を始めると、一覧の「状態」列が行ごとに処理中→結果へ移り、実行バーが進み具合に替わる。
// 終わった後の件数と失敗分の再実行は、画面の隅に常駐する `ExecutionProgress` が担当する
// (他の画面へ移動しても見え続けるため)。
function PreviewSection({ state }: { state: ReadyState }) {
  const { preview } = state

  switch (preview.status) {
    case "idle":
      return (
        <PreviewPanel>
          <PreviewPlaceholder status="idle" subject="作られるブランチ名" />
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
                  に、
                  <code className="font-mono text-[13px]">
                    {preview.source}
                  </code>{" "}
                  の最新コミットからブランチを作成します。
                  <ExcludedNote
                    outside={state.selection.outside.length}
                    excluded={countPreview(preview.report.outcomes).excluded}
                    verb="作成しません"
                  />
                </>
              }
              notice={state.executeNotice}
              label={`${state.targetCount} 件にブランチを作成`}
              icon={GitBranchIcon}
              disabled={!state.canExecute}
              onExecute={state.execute}
              progress={state.runProgress}
            />
          }
        >
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[34%] pl-4">リポジトリ</TableHead>
                <TableHead className="w-[30%]">
                  <span className="inline-flex items-center gap-1.5">
                    <ArrowRightIcon className="size-3.5" aria-hidden="true" />
                    作成されるブランチ
                  </span>
                </TableHead>
                <TableHead className="max-sm:hidden">状態</TableHead>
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
                    preview={preview}
                    mode={state.mode}
                    individualValue={
                      state.individualNames[
                        repositoryPath(item.outcome.repository)
                      ] ?? ""
                    }
                    onChangeIndividualValue={(value) =>
                      state.setIndividualName(item.outcome.repository, value)
                    }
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

function BranchCreateForm({ state }: { state: ReadyState }) {
  const loading = state.preview.status === "loading"

  return (
    <form
      className="rounded-xl border bg-card text-card-foreground"
      aria-label="ブランチ作成の条件"
      onSubmit={(event) => {
        event.preventDefault()
        if (state.canBuildPreview) state.buildPreview()
      }}
    >
      <div className="grid gap-x-8 gap-y-5 p-4 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] md:p-5">
        <div className="flex flex-col gap-2.5">
          <Label htmlFor="branch-create-source">元ブランチ</Label>
          <Input
            id="branch-create-source"
            type="text"
            className="font-mono"
            value={state.source}
            onChange={(event) => state.setSource(event.target.value)}
            placeholder="例: main"
            autoComplete="off"
            spellCheck={false}
            aria-describedby="branch-create-source-hint"
          />
          <p
            id="branch-create-source-hint"
            className="text-xs leading-relaxed text-muted-foreground"
          >
            このブランチの最新コミットから新しいブランチを作ります。元ブランチがないリポジトリには作成されません。
          </p>
        </div>

        <NamePatternFields
          idPrefix="branch-create"
          noun="ブランチ名"
          mode={state.mode}
          onModeChange={state.setMode}
          pattern={state.pattern}
          onPatternChange={state.setPattern}
          patternExample="release/{date}"
          placeholders={PLACEHOLDERS}
          dateFormat={state.dateFormat}
          dateFormatOptions={DATE_FORMAT_OPTIONS}
          onDateFormatChange={(value) => {
            if (isDateFormat(value)) state.setDateFormat(value)
          }}
          datetimeFormat={state.datetimeFormat}
          datetimeFormatOptions={DATETIME_FORMAT_OPTIONS}
          onDatetimeFormatChange={(value) => {
            if (isDateTimeFormat(value)) state.setDatetimeFormat(value)
          }}
          previewReady={state.preview.status === "ready"}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t px-4 py-3 md:px-5">
        <p className="text-xs text-muted-foreground">
          事前チェックは元ブランチと作るブランチ名を名前で引くだけです。ブランチ保護と書き込み権限は実行時に判明します。
        </p>
        {state.selection.blockedReason !== undefined && (
          <SelectionBlockedNote reason={state.selection.blockedReason} />
        )}
        <Button
          type="submit"
          variant={
            state.preview.status === "ready" && !state.individualNamesPending
              ? "outline"
              : "default"
          }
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

function BranchCreateBody({ state }: { state: BranchCreatePageState }) {
  switch (state.status) {
    case "connection-required":
    case "namespace-required":
      return <PreconditionNotice status={state.status} />
    case "ready":
      return (
        <>
          <BranchCreateForm state={state} />
          <PreviewSection state={state} />
          <PreviousRunPanel
            previousRun={state.previousRun}
            exportHistory={state.exportHistory}
          />
        </>
      )
  }
}

export function PresentationalBranchCreatePage({
  state,
}: PresentationalBranchCreatePageProps) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title={BRANCH_CREATE_OPERATION_LABEL}
        lead="元ブランチの最新コミットから、選択中の Namespace のリポジトリにブランチを一括で作成します。プレビューで対象と名前を確かめてから実行します。実行の結果は一覧の行ごとに出て、実行中も他の画面へ移動できます。"
      />

      <BranchCreateBody state={state} />
    </div>
  )
}
