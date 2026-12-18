import type { BulkOutcome, CiPreviewRow } from "@git-conductor/core"
import {
  describeCiPrecheck,
  isCiTarget,
  repositoryPath,
} from "@git-conductor/core"
import { Loader2Icon, PlayIcon, PlusIcon, XIcon } from "lucide-react"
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
import { CiRunStatus } from "../../layouts/CiRunStatus"
import { CurrentStateList } from "../../layouts/CurrentStateList"
import { ExecuteBar } from "../../layouts/ExecuteBar"
import { InfoHint } from "../../layouts/InfoHint"
import { PageHeader } from "../../layouts/PageHeader"
import { PreconditionNotice } from "../../layouts/PreconditionNotice"
import { countPreview, PreviewPanel } from "../../layouts/PreviewPanel"
import { PreviewPlaceholder } from "../../layouts/PreviewPlaceholder"
import {
  ExcludedNote,
  interleaveUnread,
  OutsideRows,
  SelectionBlockedNote,
  UnreadRow,
} from "../../layouts/PreviewSelection"
import { PreviousRunPanel } from "../../layouts/PreviousRunPanel"
import { LatestCiValue } from "../../layouts/RepositoryExtrasValue"
import { RepositoryName } from "../../layouts/RepositoryName"
import {
  RowStatus,
  type RowStatusProps,
  rowStatusOfRun,
} from "../../layouts/RowStatus"
import { TargetPanelLayout } from "../../layouts/TargetPanelLayout"
import {
  CI_RUN_OPERATION_LABEL,
  type CiRunPageState,
} from "./hooks/useCiRunPage"

export interface PresentationalCiRunPageProps {
  state: CiRunPageState
}

type ReadyState = Extract<CiRunPageState, { status: "ready" }>

function PreviewRow({
  outcome,
  runStatus,
}: {
  outcome: BulkOutcome<CiPreviewRow>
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
        <TableCell className="text-muted-foreground">-</TableCell>
        <TableCell className="max-w-0 max-sm:hidden">
          <RowStatus tone="failed" reason={outcome.reason} />
        </TableCell>
      </TableRow>
    )
  }

  const row = outcome.value
  const target = isCiTarget(row.precheck)
  const status: RowStatusProps =
    runStatus !== undefined
      ? rowStatusOfRun(runStatus)
      : {
          tone: target ? "target" : "excluded",
          reason: target ? undefined : describeCiPrecheck(row.precheck),
          severity: "error",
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
        {row.branch}
      </TableCell>
      <TableCell>
        <CiRunStatus status={row.latest?.status} href={row.latest?.webUrl} />
      </TableCell>
      <TableCell className="max-w-0 max-sm:hidden">
        <RowStatus {...status} />
      </TableCell>
    </TableRow>
  )
}

// 実行を始めると、一覧の「事前チェック」列が行ごとに処理中→結果(開始した CiRun へのリンク)へ
// 移る。終わった後の件数と失敗分の再実行は、画面の隅の `ExecutionProgress` が担当する。
function PreviewSection({ state }: { state: ReadyState }) {
  const { preview } = state

  if (preview.status !== "ready") {
    const { currentList } = state
    return (
      <PreviewPanel
        hint={
          currentList !== undefined && preview.status === "idle"
            ? "プレビューを作ると、CI の開始内容と事前チェックが入ります。"
            : undefined
        }
      >
        <PreviewPlaceholder
          {...preview}
          {...(currentList === undefined
            ? { subject: "CI の開始内容" }
            : {
                idle: (
                  <CurrentStateList
                    rows={currentList.rows}
                    outside={currentList.outside}
                    columns={[
                      {
                        header: "デフォルトブランチ",
                        className: "font-mono text-[13px]",
                        cell: (summary) => summary.defaultBranch,
                      },
                      {
                        header: `直近の${state.ciRunTerm}`,
                        cell: (summary) => (
                          <LatestCiValue
                            extras={currentList.extras.get(
                              repositoryPath(summary.repository),
                            )}
                            kind={state.kind}
                          />
                        ),
                      },
                    ]}
                  />
                ),
              })}
          onRetry={state.buildPreview}
        />
      </PreviewPanel>
    )
  }

  const counts = countPreview(preview.report.outcomes, (row) =>
    isCiTarget(row.precheck),
  )
  return (
    <PreviewPanel
      summary={{
        counts: {
          ...counts,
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
              <strong className="font-semibold">{state.namespace.label}</strong>{" "}
              の選択{" "}
              <span className="tabular-nums">
                {state.selection.selectedCount} 件
              </span>
              のうち{" "}
              <strong className="font-semibold tabular-nums">
                {state.targetCount} 件
              </strong>
              で、
              {preview.branch === "" ? (
                "各リポジトリのデフォルトブランチ"
              ) : (
                <code className="font-mono text-[13px]">{preview.branch}</code>
              )}
              {preview.workflow !== undefined && (
                <>
                  {" "}
                  の{" "}
                  <code className="font-mono text-[13px]">
                    {preview.workflow}
                  </code>
                </>
              )}{" "}
              の CI を開始します。
              <ExcludedNote
                outside={state.selection.outside.length}
                excluded={counts.excluded}
                verb="開始しません"
              />
            </>
          }
          notice={state.executeNotice}
          label={`${state.targetCount} 件で CI を実行`}
          icon={PlayIcon}
          disabled={!state.canExecute}
          onExecute={state.execute}
          progress={state.runProgress}
        />
      }
    >
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-[28%] pl-4">リポジトリ</TableHead>
            <TableHead className="w-[16%]">ブランチ</TableHead>
            <TableHead className="w-[18%] max-sm:whitespace-normal">
              直近の{state.ciRunTerm}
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
                  { hiddenOnNarrow: false },
                ]}
              />
            ) : (
              <PreviewRow
                key={repositoryPath(item.outcome.repository)}
                outcome={item.outcome}
                runStatus={
                  state.rowRunStatuses[repositoryPath(item.outcome.repository)]
                }
              />
            ),
          )}
          <OutsideRows repositories={state.selection.outside} columnCount={4} />
        </TableBody>
      </Table>
    </PreviewPanel>
  )
}

function CiInputFields({ state }: { state: ReadyState }) {
  return (
    <div className="flex flex-col gap-2.5">
      <Label>CI に渡す入力(任意)</Label>
      {state.inputRows.length > 0 && (
        <ul className="flex flex-col gap-2">
          {state.inputRows.map((row, index) => (
            <li key={row.id} className="flex items-center gap-2">
              <Input
                type="text"
                className="max-w-48 font-mono"
                value={row.key}
                onChange={(event) =>
                  state.updateInputRow(row.id, { key: event.target.value })
                }
                placeholder="キー"
                aria-label={`入力 ${index + 1} のキー`}
                autoComplete="off"
                spellCheck={false}
              />
              <span className="text-muted-foreground" aria-hidden="true">
                =
              </span>
              <Input
                type="text"
                className="max-w-64 font-mono"
                value={row.value}
                onChange={(event) =>
                  state.updateInputRow(row.id, { value: event.target.value })
                }
                placeholder="値"
                aria-label={`入力 ${index + 1} の値`}
                autoComplete="off"
                spellCheck={false}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`入力 ${index + 1} を削除`}
                onClick={() => state.removeInputRow(row.id)}
              >
                <XIcon aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {state.inputError !== undefined && (
        <p className="text-xs text-destructive">{state.inputError}</p>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        onClick={state.addInputRow}
      >
        <PlusIcon aria-hidden="true" />
        入力を追加
      </Button>
    </div>
  )
}

function CiRunForm({ state }: { state: ReadyState }) {
  const loading = state.preview.status === "loading"

  return (
    <form
      className="rounded-xl border bg-card text-card-foreground"
      aria-label="CI 実行の条件"
      onSubmit={(event) => {
        event.preventDefault()
        if (state.canBuildPreview) state.buildPreview()
      }}
    >
      <div className="flex flex-col gap-5 p-4 md:p-5">
        <div className="flex flex-col gap-2.5">
          <Label htmlFor="ci-branch">ブランチ</Label>
          <Input
            id="ci-branch"
            type="text"
            className="max-w-80 font-mono"
            value={state.branch}
            onChange={(event) => state.setBranch(event.target.value)}
            placeholder="空ならデフォルトブランチ"
            autoComplete="off"
            spellCheck={false}
          />
        </div>

        {state.workflowRequirement === "required" && (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center gap-1">
              <Label htmlFor="ci-workflow">ワークフロー(必須)</Label>
              <InfoHint label="手動での開始の条件について">
                手動での開始(workflow_dispatch)を持つワークフローのファイル名です。
              </InfoHint>
            </div>
            <Input
              id="ci-workflow"
              type="text"
              className="max-w-80 font-mono"
              value={state.workflow}
              onChange={(event) => state.setWorkflow(event.target.value)}
              placeholder="例: ci.yml"
              required
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        )}

        <CiInputFields state={state} />
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t px-4 py-3 md:px-5">
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          事前チェック
          <InfoHint label="事前チェックについて">
            事前チェックはブランチの有無
            {state.workflowRequirement === "required" && "とワークフローの有無"}
            だけです。CI の設定・手動での開始の可否・権限は実行時に判明します。
          </InfoHint>
        </span>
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

function CiRunBody({ state }: { state: CiRunPageState }) {
  switch (state.status) {
    case "connection-required":
    case "namespace-required":
      return <PreconditionNotice status={state.status} />
    case "ready":
      return (
        <>
          <CiRunForm state={state} />
          <PreviewSection state={state} />
          <PreviousRunPanel
            previousRun={state.previousRun}
            exportHistory={state.exportHistory}
          />
        </>
      )
  }
}

export function PresentationalCiRunPage({
  state,
}: PresentationalCiRunPageProps) {
  return (
    <TargetPanelLayout header={<PageHeader title={CI_RUN_OPERATION_LABEL} />}>
      <CiRunBody state={state} />
    </TargetPanelLayout>
  )
}
