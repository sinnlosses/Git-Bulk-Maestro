import type {
  BulkOutcome,
  ChangeRequestPreviewRow,
} from "@git-bulk-maestro/core"
import {
  describeChangeRequestPrecheck,
  isChangeRequestTarget,
  repositoryPath,
} from "@git-bulk-maestro/core"
import { ArrowRightIcon, GitPullRequestIcon, Loader2Icon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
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
import { Textarea } from "@/components/ui/textarea"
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
  CHANGE_REQUEST_OPERATION_LABEL,
  type ChangeRequestPageState,
} from "./hooks/useChangeRequestPage"

export interface PresentationalChangeRequestPageProps {
  state: ChangeRequestPageState
}

type ReadyState = Extract<ChangeRequestPageState, { status: "ready" }>

// `{next-*}` はタグを基準に採番するもので、タイトルでは解決できない扱いにする。
const PLACEHOLDERS = [
  { name: "{source}", description: "ソースブランチ" },
  { name: "{target}", description: "ターゲットブランチ" },
  { name: "{repo}", description: "リポジトリ名" },
  { name: "{namespace}", description: "Namespace のパス" },
  { name: "{date}", description: "プレビュー作成時点の日付" },
  { name: "{datetime}", description: "プレビュー作成時点の日時" },
] as const

// 差分がない・既に提案がある、は誤りではなく「出さなくてよい」状態なので赤くしない。
function precheckSeverity(
  row: ChangeRequestPreviewRow,
): NonNullable<RowStatusProps["severity"]> {
  switch (row.precheck.status) {
    case "no-difference":
    case "existing-change-request":
      return "info"
    case "clear":
    case "cannot-resolve-title":
    case "missing-source-branch":
    case "missing-target-branch":
    case "same-branch":
      return "error"
  }
}

function PreviewRow({
  outcome,
  runStatus,
}: {
  outcome: BulkOutcome<ChangeRequestPreviewRow>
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
        <TableCell className="text-muted-foreground max-sm:hidden">-</TableCell>
        <TableCell className="max-w-0 max-sm:hidden">
          <RowStatus tone="failed" reason={outcome.reason} />
        </TableCell>
      </TableRow>
    )
  }

  const row = outcome.value
  const target = isChangeRequestTarget(row.precheck)
  const title =
    row.titleResolution.status === "resolved" ? row.titleResolution.value : "-"
  const status: RowStatusProps =
    runStatus !== undefined
      ? rowStatusOfRun(runStatus)
      : {
          tone: target ? "target" : "excluded",
          reason:
            row.precheck.status === "clear"
              ? undefined
              : describeChangeRequestPrecheck(row.precheck),
          // 既存の変更リクエストは、その番号の説明をリンクにする。
          href:
            row.precheck.status === "existing-change-request"
              ? row.precheck.existing.webUrl
              : undefined,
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
          <span>{row.source}</span>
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
            {row.target}
          </span>
        </span>
      </TableCell>
      <TableCell className="max-sm:hidden">{title}</TableCell>
      <TableCell className="max-w-0 max-sm:hidden">
        <RowStatus {...status} />
      </TableCell>
    </TableRow>
  )
}

function countPreview(
  outcomes: readonly BulkOutcome<ChangeRequestPreviewRow>[],
): PreviewCounts {
  const counts = { target: 0, excluded: 0, failed: 0 }
  for (const outcome of outcomes) {
    if (outcome.status === "rejected") counts.failed += 1
    else if (isChangeRequestTarget(outcome.value.precheck)) counts.target += 1
    else counts.excluded += 1
  }
  return counts
}

// 実行を始めると、一覧の「状態」列が行ごとに処理中→結果へ移り、実行バーが進み具合に替わる。
// 終わった後の件数と失敗分の再実行は、画面の隅に常駐する `ExecutionProgress` が担当する。
function PreviewSection({ state }: { state: ReadyState }) {
  const { preview } = state

  switch (preview.status) {
    case "idle":
      return (
        <PreviewPanel>
          <PreviewPlaceholder status="idle" subject="作られる変更リクエスト" />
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
                  から
                  {preview.target === "" ? (
                    "各リポジトリのデフォルトブランチ"
                  ) : (
                    <code className="font-mono text-[13px]">
                      {preview.target}
                    </code>
                  )}
                  への{preview.draft ? "下書きの" : ""}
                  変更リクエストを作成します。
                  <ExcludedNote
                    outside={state.selection.outside.length}
                    excluded={countPreview(preview.report.outcomes).excluded}
                    verb="作成しません"
                  />
                </>
              }
              notice={state.executeNotice}
              label={`${state.targetCount} 件に変更リクエストを作成`}
              icon={GitPullRequestIcon}
              disabled={!state.canExecute}
              onExecute={state.execute}
              progress={state.runProgress}
            />
          }
        >
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[23%] pl-4">リポジトリ</TableHead>
                <TableHead className="w-[22%]">ソース → ターゲット</TableHead>
                <TableHead className="w-[22%] max-sm:hidden">
                  タイトル
                </TableHead>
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
                    valueColumns={[
                      { hiddenOnNarrow: false },
                      { hiddenOnNarrow: true },
                    ]}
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
                columnCount={4}
              />
            </TableBody>
          </Table>
        </PreviewPanel>
      )
  }
}

function ChangeRequestForm({ state }: { state: ReadyState }) {
  const loading = state.preview.status === "loading"

  return (
    <form
      className="rounded-xl border bg-card text-card-foreground"
      aria-label="変更リクエストの条件"
      onSubmit={(event) => {
        event.preventDefault()
        if (state.canBuildPreview) state.buildPreview()
      }}
    >
      <div className="grid gap-x-8 gap-y-5 p-4 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] md:p-5">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2.5">
            <Label htmlFor="change-request-source">ソースブランチ</Label>
            <Input
              id="change-request-source"
              type="text"
              className="font-mono"
              value={state.source}
              onChange={(event) => state.setSource(event.target.value)}
              placeholder="例: release/2026-07-02"
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <div className="flex flex-col gap-2.5">
            <Label htmlFor="change-request-target">ターゲットブランチ</Label>
            <Input
              id="change-request-target"
              type="text"
              className="font-mono"
              value={state.target}
              onChange={(event) => state.setTarget(event.target.value)}
              placeholder="空ならデフォルトブランチ"
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex min-w-0 flex-col gap-2.5">
            <Label htmlFor="change-request-title">タイトルのパターン</Label>
            <Input
              id="change-request-title"
              type="text"
              className="font-mono"
              value={state.title}
              onChange={(event) => state.setTitle(event.target.value)}
              placeholder="例: Release {date}"
              autoComplete="off"
              spellCheck={false}
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {PLACEHOLDERS.map((placeholder) => (
                <button
                  key={placeholder.name}
                  type="button"
                  className="rounded-md border bg-muted/60 px-1.5 py-0.5 font-mono text-xs text-muted-foreground transition-colors hover:border-ring/60 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                  onClick={() =>
                    state.setTitle(`${state.title}${placeholder.name}`)
                  }
                  title={placeholder.description}
                  aria-label={`${placeholder.name} をタイトルの末尾に追加(${placeholder.description})`}
                >
                  {placeholder.name}
                </button>
              ))}
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-2.5">
            <Label htmlFor="change-request-description">説明</Label>
            <Textarea
              id="change-request-description"
              className="max-h-28 min-h-14 resize-y"
              rows={2}
              value={state.description}
              onChange={(event) => state.setDescription(event.target.value)}
              placeholder="任意。プレースホルダは解決せず、そのまま送ります"
              spellCheck={false}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t px-4 py-3 md:px-5">
        <div className="flex items-center gap-2">
          <Checkbox
            id="change-request-draft"
            checked={state.draft}
            onCheckedChange={(checked) => state.setDraft(checked === true)}
          />
          <Label htmlFor="change-request-draft" className="font-normal">
            下書きとして作成
          </Label>
        </div>
        <p className="text-xs text-muted-foreground">
          事前チェックはブランチの有無・差分・同じ組のオープンな変更リクエストだけです。ブランチ保護と書き込み権限は実行時に判明します。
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

function ChangeRequestBody({ state }: { state: ChangeRequestPageState }) {
  switch (state.status) {
    case "connection-required":
    case "namespace-required":
      return <PreconditionNotice status={state.status} />
    case "ready":
      return (
        <>
          <ChangeRequestForm state={state} />
          <PreviewSection state={state} />
          <PreviousRunPanel
            previousRun={state.previousRun}
            exportHistory={state.exportHistory}
          />
        </>
      )
  }
}

export function PresentationalChangeRequestPage({
  state,
}: PresentationalChangeRequestPageProps) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title={
          state.status === "ready"
            ? state.heading
            : CHANGE_REQUEST_OPERATION_LABEL
        }
        lead="ソースブランチからターゲットブランチへの変更リクエストを、選択中の Namespace のリポジトリに一括で作成します。プレビューで対象と事前チェックを確かめてから実行します。"
      />

      <ChangeRequestBody state={state} />
    </div>
  )
}
