import {
  type BulkOutcome,
  type BulkReport,
  changeRequestLabel,
  ciRunLabel,
  type PlatformKind,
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
import { Checkbox } from "@/components/ui/checkbox"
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import type { RowExtras } from "../../../features/repositoryExtras"
import { CiRunStatus } from "../../layouts/CiRunStatus"
import { ExternalLink } from "../../layouts/ExternalLink"
import { InfoHint } from "../../layouts/InfoHint"
import { NewBadge } from "../../layouts/NewBadge"
import { PageHeader } from "../../layouts/PageHeader"
import { PreconditionNotice } from "../../layouts/PreconditionNotice"
import { RepositoryName } from "../../layouts/RepositoryName"
import { NamespaceSwitch } from "./components/NamespaceSwitch"
import type {
  DashboardPageState,
  DashboardSelection,
} from "./hooks/useDashboardPage"

export interface PresentationalDashboardPageProps {
  state: DashboardPageState
}

type ListState = Exclude<
  DashboardPageState,
  { status: "connection-required" | "namespace-required" }
>

function ExtrasFailure({ reason }: { reason: string }) {
  return (
    <span
      className="flex min-w-0 basis-full items-center gap-1 text-xs text-destructive"
      title={reason}
    >
      <CircleAlertIcon className="size-3.5 flex-none" aria-hidden="true" />
      <span className="truncate">取得失敗: {reason}</span>
    </span>
  )
}

function LatestTagValue({ extras }: { extras: RowExtras | undefined }) {
  if (extras === undefined || extras.status === "loading") {
    return <Skeleton className="h-4 w-16" aria-label="最新タグを取得中" />
  }
  const result = extras.extras.latestTag
  if (result.status === "failed")
    return <ExtrasFailure reason={result.reason} />
  const tag = result.value
  if (tag === undefined) {
    return <span className="text-muted-foreground">なし</span>
  }
  if (tag.webUrl === undefined) {
    return <span className="font-mono text-[13px]">{tag.name}</span>
  }
  return (
    <ExternalLink href={tag.webUrl} className="font-mono text-[13px]">
      {tag.name}
    </ExternalLink>
  )
}

function LatestCiValue({
  extras,
  kind,
}: {
  extras: RowExtras | undefined
  kind: PlatformKind
}) {
  if (extras === undefined || extras.status === "loading") {
    return (
      <Skeleton
        className="h-5 w-16 rounded-full"
        aria-label={`直近の${ciRunLabel(kind)}を取得中`}
      />
    )
  }
  const result = extras.extras.latestCi
  if (result.status === "failed")
    return <ExtrasFailure reason={result.reason} />
  return (
    <CiRunStatus status={result.value?.status} href={result.value?.webUrl} />
  )
}

function RepositoryRow({
  outcome,
  selection,
  extras,
  kind,
}: {
  outcome: BulkOutcome<RepositorySummary>
  selection: DashboardSelection
  extras: RowExtras | undefined
  kind: PlatformKind
}) {
  const path = repositoryPath(outcome.repository)
  const selected = selection.selectedPaths.has(path)

  return (
    <TableRow
      className={cn(!selected && "text-muted-foreground")}
      data-selected={selected}
    >
      <TableCell className="w-10 pl-4">
        <Checkbox
          checked={selected}
          onCheckedChange={() => selection.onToggle(path)}
          aria-label={`${path} を選択`}
        />
      </TableCell>
      <TableCell>
        <span className="flex items-center gap-2.5">
          <FolderGit2Icon
            className="size-4 flex-none text-muted-foreground max-sm:hidden"
            aria-hidden="true"
          />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="flex items-center gap-2">
              <RepositoryName
                path={path}
                href={
                  outcome.status === "fulfilled"
                    ? outcome.value.webUrl
                    : undefined
                }
              />
              {selection.newPaths.has(path) && <NewBadge />}
            </span>
            {outcome.status === "fulfilled" && (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground sm:hidden">
                <span className="font-mono">{outcome.value.defaultBranch}</span>
                <LatestTagValue extras={extras} />
                <span className="flex basis-full">
                  <LatestCiValue extras={extras} kind={kind} />
                </span>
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
          <TableCell className="max-w-44 max-sm:hidden">
            <span className="flex min-w-0 flex-wrap items-center">
              <LatestTagValue extras={extras} />
            </span>
          </TableCell>
          <TableCell className="text-right tabular-nums">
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
          <TableCell className="max-w-44 pr-4 max-sm:hidden">
            <span className="flex min-w-0 flex-wrap items-center">
              <LatestCiValue extras={extras} kind={kind} />
            </span>
          </TableCell>
        </>
      ) : (
        <TableCell colSpan={4} className="max-w-0 pr-4">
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

function SelectionToolbar({
  report,
  selection,
}: {
  report: BulkReport<RepositorySummary>
  selection: DashboardSelection
}) {
  const total = report.outcomes.length
  const added = report.outcomes
    .map((outcome) => outcome.repository)
    .filter((repository) => selection.newPaths.has(repositoryPath(repository)))
    .map((repository) => repository.name)

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3 text-sm">
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={selection.onlySelected ? "selected" : "all"}
        onValueChange={(value) => {
          if (value !== "") selection.onChangeOnlySelected(value === "selected")
        }}
        aria-label="表示するリポジトリ"
      >
        <ToggleGroupItem value="selected" className="tabular-nums">
          選択中 {selection.selectedPaths.size}
        </ToggleGroupItem>
        <ToggleGroupItem value="all" className="tabular-nums">
          すべて {total}
        </ToggleGroupItem>
      </ToggleGroup>
      {added.length > 0 && (
        <span className="min-w-0 flex-1 text-xs text-muted-foreground">
          {added.join("・")} は前回の選択以降に増えたため、選択していません
        </span>
      )}
      <span className="ml-auto flex items-center gap-1">
        <Button variant="ghost" size="xs" onClick={selection.onSelectAll}>
          すべて選択
        </Button>
        <Button variant="ghost" size="xs" onClick={selection.onDeselectAll}>
          すべて解除
        </Button>
      </span>
    </div>
  )
}

function TableFrame({
  state,
  children,
  toolbar,
  selection,
  total,
}: {
  state: ListState
  children: ReactNode
  toolbar?: ReactNode
  selection?: DashboardSelection
  total?: number
}) {
  const selectedCount = selection?.selectedPaths.size ?? 0
  const headChecked =
    selectedCount === 0
      ? false
      : selectedCount === total
        ? true
        : ("indeterminate" as const)

  return (
    <section
      className="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-xs"
      aria-label="リポジトリの一覧"
    >
      {toolbar}
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-10 pl-4">
              {selection !== undefined && (
                <Checkbox
                  checked={headChecked}
                  onCheckedChange={() =>
                    selectedCount === total
                      ? selection.onDeselectAll()
                      : selection.onSelectAll()
                  }
                  aria-label="すべてのリポジトリを選択または解除"
                />
              )}
            </TableHead>
            <TableHead className="w-1/2">リポジトリ</TableHead>
            <TableHead className="max-sm:hidden">デフォルトブランチ</TableHead>
            <TableHead className="max-sm:hidden">最新タグ</TableHead>
            <TableHead className="text-right max-sm:whitespace-normal">
              未対応の{changeRequestLabel(state.kind)}
            </TableHead>
            <TableHead className="pr-4 max-sm:hidden">
              直近の{ciRunLabel(state.kind)}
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
                    <TableCell className="w-10 pl-4">
                      <Skeleton className="size-4" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-56" />
                    </TableCell>
                    <TableCell className="max-sm:hidden">
                      <Skeleton className="h-5 w-20" />
                    </TableCell>
                    <TableCell className="max-sm:hidden">
                      <Skeleton className="h-4 w-16" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="ml-auto h-4 w-6" />
                    </TableCell>
                    <TableCell className="pr-4 max-sm:hidden">
                      <Skeleton className="h-5 w-16 rounded-full" />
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
              <TableFrame
                state={state}
                selection={state.selection}
                total={state.report.outcomes.length}
                toolbar={
                  <SelectionToolbar
                    report={state.report}
                    selection={state.selection}
                  />
                }
              >
                {state.report.outcomes
                  .filter(
                    (outcome) =>
                      !state.selection.onlySelected ||
                      state.selection.selectedPaths.has(
                        repositoryPath(outcome.repository),
                      ),
                  )
                  .map((outcome) => (
                    <RepositoryRow
                      key={repositoryPath(outcome.repository)}
                      outcome={outcome}
                      selection={state.selection}
                      extras={state.extras.get(
                        repositoryPath(outcome.repository),
                      )}
                      kind={state.kind}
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
        actions={
          <>
            <NamespaceSwitch />
            {state.status === "connection-required" ||
            state.status === "namespace-required" ||
            state.status === "error" ? undefined : (
              <span className="inline-flex items-center gap-1">
                {resync}
                <InfoHint label="取得結果の保持について">
                  取得結果は画面を移っても保持し、再同期か再読み込みで取得し直します。ページングは持たず全件を出します。
                </InfoHint>
              </span>
            )}
          </>
        }
      />

      <DashboardBody state={state} />
    </div>
  )
}
