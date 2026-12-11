import type { BulkOutcome, TagPreviewRow } from "@git-bulk-maestro/core"
import {
  describeTagPrecheck,
  isTagCreationTarget,
  repositoryPath,
} from "@git-bulk-maestro/core"
import { ArrowRightIcon, Loader2Icon, TagIcon } from "lucide-react"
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
  TAG_CREATE_OPERATION_LABEL,
  type TagCreatePageState,
} from "./hooks/useTagCreatePage"

export interface PresentationalTagCreatePageProps {
  state: TagCreatePageState
}

type ReadyState = Extract<TagCreatePageState, { status: "ready" }>
type TagNameMode = ReadyState["mode"]
type ReadyPreview = Extract<ReadyState["preview"], { status: "ready" }>

const PLACEHOLDERS = [
  { name: "{next-major}", description: "最新タグの major を +1" },
  { name: "{next-minor}", description: "最新タグの minor を +1" },
  { name: "{next-patch}", description: "最新タグの patch を +1" },
  { name: "{date}", description: "プレビュー作成時点の日付" },
  { name: "{datetime}", description: "プレビュー作成時点の日時" },
  { name: "{repo}", description: "リポジトリ名" },
  { name: "{namespace}", description: "Namespace のパス" },
] as const

function LatestTagCell({ tag }: { tag: TagPreviewRow["latestTag"] }) {
  if (tag === undefined)
    return <span className="text-muted-foreground">タグなし</span>
  if (tag.webUrl === undefined) return <span>{tag.name}</span>
  return (
    <a
      className="underline decoration-border hover:decoration-foreground"
      href={tag.webUrl}
      target="_blank"
      rel="noreferrer"
    >
      {tag.name}
    </a>
  )
}

function NewTagCell({
  mode,
  row,
  target,
  individualValue,
  individualPending,
  onChangeIndividualValue,
}: {
  mode: TagNameMode
  row: TagPreviewRow
  target: boolean
  individualValue: string
  /** 入力欄の値が、出ているプレビューにまだ反映されていない。 */
  individualPending: boolean
  onChangeIndividualValue: (value: string) => void
}) {
  if (mode === "individual") {
    return (
      <Input
        className={cn(
          "h-8 min-w-32 font-mono text-[13px]",
          individualPending && "border-warning",
        )}
        type="text"
        value={individualValue}
        onChange={(event) => onChangeIndividualValue(event.target.value)}
        placeholder="タグ名を入力"
        aria-label={`${repositoryPath(row.repository)} のタグ名`}
        autoComplete="off"
        spellCheck={false}
      />
    )
  }
  if (row.newTagResolution.status !== "resolved")
    return <span className="text-muted-foreground">-</span>
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5",
        target
          ? "bg-success/10 font-medium text-success"
          : "text-muted-foreground",
      )}
    >
      {row.newTagResolution.value}
    </span>
  )
}

// 個別入力で名前が決まらないのは未入力のときだけで、誤りではなく入力待ちなので赤くしない。
function severityOf(row: TagPreviewRow, mode: TagNameMode): "info" | "error" {
  if (row.precheck.status === "duplicate-tag-name") return "error"
  if (row.precheck.status === "cannot-resolve-name")
    return mode === "individual" ? "info" : "error"
  return "info"
}

const PENDING_INDIVIDUAL_STATUS: RowStatusProps = {
  tone: "warning",
  reason: "入力がまだ事前チェックに反映されていません",
}

function precheckStatusOf(
  row: TagPreviewRow,
  target: boolean,
  ref: string,
  mode: TagNameMode,
): RowStatusProps {
  // 既存タグが無いと対象ブランチの有無を確かめられないため、`hasTargetBranch` が false の行は
  // 確かに見つからなかった行だけ。対象のままなので、実行すると失敗する見込みを先に見せる。
  if (target && !row.hasTargetBranch) {
    return {
      tone: "warning",
      reason: `対象ブランチ ${ref} が見つからず、実行すると失敗する見込みです`,
    }
  }
  return {
    tone: target ? "target" : "excluded",
    reason:
      row.precheck.status === "clear"
        ? undefined
        : describeTagPrecheck(row.precheck),
    severity: severityOf(row, mode),
  }
}

function PreviewRow({
  outcome,
  preview,
  mode,
  includeUnchanged,
  individualValue,
  onChangeIndividualValue,
  runStatus,
}: {
  outcome: BulkOutcome<TagPreviewRow>
  preview: ReadyPreview
  mode: TagNameMode
  includeUnchanged: boolean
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
        <TableCell className="text-muted-foreground max-sm:hidden">-</TableCell>
        <TableCell className="text-muted-foreground">-</TableCell>
        <TableCell className="max-w-0 max-sm:hidden">
          <RowStatus tone="failed" reason={outcome.reason} />
        </TableCell>
      </TableRow>
    )
  }

  const row = outcome.value
  const target = isTagCreationTarget(row.precheck, includeUnchanged)
  const individualPending =
    mode === "individual" &&
    individualValue.trim() !== (preview.individualSnapshot[path] ?? "").trim()
  const status =
    runStatus !== undefined
      ? rowStatusOfRun(runStatus)
      : individualPending
        ? PENDING_INDIVIDUAL_STATUS
        : precheckStatusOf(row, target, preview.ref, mode)

  return (
    <TableRow className={cn(!target && "text-muted-foreground")}>
      <TableCell className="pl-4 max-sm:whitespace-normal">
        {/* 狭い画面では状態の列を畳み、リポジトリ名の下に重ねる。 */}
        <span className="flex flex-col gap-1">
          <span className={cn(target && "text-foreground")}>
            <RepositoryName path={path} />
          </span>
          <span className="font-mono text-xs text-muted-foreground sm:hidden">
            最新 {row.latestTag?.name ?? "タグなし"}
          </span>
          <span className="sm:hidden">
            <RowStatus {...status} />
          </span>
        </span>
      </TableCell>
      <TableCell className="font-mono text-[13px] max-sm:hidden">
        <LatestTagCell tag={row.latestTag} />
      </TableCell>
      <TableCell className="font-mono text-[13px]">
        <NewTagCell
          mode={mode}
          row={row}
          target={target}
          individualValue={individualValue}
          individualPending={individualPending}
          onChangeIndividualValue={onChangeIndividualValue}
        />
      </TableCell>
      <TableCell className="max-w-0 max-sm:hidden">
        <RowStatus {...status} />
      </TableCell>
    </TableRow>
  )
}

function countPreview(
  outcomes: readonly BulkOutcome<TagPreviewRow>[],
  includeUnchanged: boolean,
): PreviewCounts {
  const counts = { target: 0, excluded: 0, failed: 0 }
  for (const outcome of outcomes) {
    if (outcome.status === "rejected") counts.failed += 1
    else if (isTagCreationTarget(outcome.value.precheck, includeUnchanged))
      counts.target += 1
    else counts.excluded += 1
  }
  return counts
}

// 対象のうち、対象ブランチが見つからなかった件数。実行の直前にもう一度見せる。
function countMissingBranch(
  outcomes: readonly BulkOutcome<TagPreviewRow>[],
  includeUnchanged: boolean,
): number {
  return outcomes.filter(
    (outcome) =>
      outcome.status === "fulfilled" &&
      isTagCreationTarget(outcome.value.precheck, includeUnchanged) &&
      !outcome.value.hasTargetBranch,
  ).length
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
          <PreviewPlaceholder status="idle" subject="作られるタグ名" />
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
    case "ready": {
      const missingBranch = countMissingBranch(
        preview.report.outcomes,
        state.includeUnchanged,
      )
      const counts = countPreview(
        preview.report.outcomes,
        state.includeUnchanged,
      )
      return (
        <PreviewPanel
          summary={{
            counts: { ...counts, outside: state.selection.outside.length },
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
                  <code className="font-mono text-[13px]">{preview.ref}</code>{" "}
                  の最新コミットへタグを作成します。
                  {missingBranch > 0 && (
                    <span className="text-warning">
                      うち{" "}
                      <strong className="font-semibold tabular-nums">
                        {missingBranch} 件
                      </strong>{" "}
                      は対象ブランチが見つかりません。
                    </span>
                  )}
                  <ExcludedNote
                    outside={state.selection.outside.length}
                    excluded={counts.excluded}
                    verb="作成しません"
                  />
                </>
              }
              notice={state.executeNotice}
              label={`${state.targetCount} 件にタグを作成`}
              icon={TagIcon}
              disabled={!state.canExecute}
              onExecute={state.execute}
              progress={state.runProgress}
            />
          }
        >
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[32%] pl-4">リポジトリ</TableHead>
                <TableHead className="w-[16%] max-sm:hidden">
                  最新タグ
                </TableHead>
                <TableHead className="w-[20%]">
                  <span className="inline-flex items-center gap-1.5">
                    <ArrowRightIcon className="size-3.5" aria-hidden="true" />
                    新しいタグ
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
                    valueColumns={[
                      { hiddenOnNarrow: true },
                      { hiddenOnNarrow: false },
                    ]}
                  />
                ) : (
                  <PreviewRow
                    key={repositoryPath(item.outcome.repository)}
                    outcome={item.outcome}
                    preview={preview}
                    mode={state.mode}
                    includeUnchanged={state.includeUnchanged}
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
                columnCount={4}
              />
            </TableBody>
          </Table>
        </PreviewPanel>
      )
    }
  }
}

function TagCreateForm({ state }: { state: ReadyState }) {
  const loading = state.preview.status === "loading"

  return (
    <form
      className="rounded-xl border bg-card text-card-foreground"
      aria-label="タグ作成の条件"
      onSubmit={(event) => {
        event.preventDefault()
        if (state.canBuildPreview) state.buildPreview()
      }}
    >
      <div className="grid gap-x-8 gap-y-5 p-4 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] md:p-5">
        <div className="flex flex-col gap-2.5">
          <Label htmlFor="tag-create-ref">対象ブランチ</Label>
          <Input
            id="tag-create-ref"
            type="text"
            className="font-mono"
            value={state.ref}
            onChange={(event) => state.setRef(event.target.value)}
            placeholder="例: release/2026-07-02"
            autoComplete="off"
            spellCheck={false}
            aria-describedby="tag-create-ref-hint"
          />
          <p
            id="tag-create-ref-hint"
            className="text-xs leading-relaxed text-muted-foreground"
          >
            このブランチの最新コミットに軽量タグを付けます。ブランチがないリポジトリには作成されません。
          </p>
        </div>

        <NamePatternFields
          idPrefix="tag-create"
          noun="タグ名"
          mode={state.mode}
          onModeChange={state.setMode}
          pattern={state.pattern}
          onPatternChange={state.setPattern}
          patternExample="v{next-patch}"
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
        <div className="flex items-start gap-2.5">
          <Checkbox
            id="tag-create-include-unchanged"
            className="mt-0.5"
            checked={state.includeUnchanged}
            onCheckedChange={(checked) =>
              state.setIncludeUnchanged(checked === true)
            }
          />
          <div className="flex flex-col gap-0.5">
            <Label htmlFor="tag-create-include-unchanged">
              差分がないリポジトリも対象に含める
            </Label>
            <span className="text-xs text-muted-foreground">
              最新タグ以降にコミットがないリポジトリにもタグを作成します
            </span>
          </div>
        </div>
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

function TagCreateBody({ state }: { state: TagCreatePageState }) {
  switch (state.status) {
    case "connection-required":
    case "namespace-required":
      return <PreconditionNotice status={state.status} />
    case "ready":
      return (
        <>
          <TagCreateForm state={state} />
          <PreviewSection state={state} />
          <PreviousRunPanel
            previousRun={state.previousRun}
            exportHistory={state.exportHistory}
          />
        </>
      )
  }
}

export function PresentationalTagCreatePage({
  state,
}: PresentationalTagCreatePageProps) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title={TAG_CREATE_OPERATION_LABEL}
        lead="対象ブランチの最新コミットに軽量タグを一括で作成します。プレビューで対象と名前を確かめてから実行します。実行の結果は一覧の行ごとに出て、実行中も他の画面へ移動できます。"
      />

      <TagCreateBody state={state} />
    </div>
  )
}
