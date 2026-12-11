import {
  type BulkOutcome,
  type DiffRow,
  repositoryPath,
  shortSha,
} from "@git-bulk-maestro/core"
import {
  ChevronRightIcon,
  ClipboardCopyIcon,
  DownloadIcon,
  GitCompareIcon,
  Loader2Icon,
} from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { DiffStatus } from "../../layouts/DiffStatus"
import { PageHeader } from "../../layouts/PageHeader"
import { PreconditionNotice } from "../../layouts/PreconditionNotice"
import { PreviewPlaceholder } from "../../layouts/PreviewPlaceholder"
import {
  OutsideRows,
  SelectionBlockedNote,
} from "../../layouts/PreviewSelection"
import { RepositoryName } from "../../layouts/RepositoryName"
import { RowStatus } from "../../layouts/RowStatus"
import {
  type DiffPageState,
  REF_KINDS,
  type RefInput,
  type RefKind,
} from "./hooks/useDiffPage"

export interface PresentationalDiffPageProps {
  state: DiffPageState
}

type ReadyState = Extract<DiffPageState, { status: "ready" }>

const REF_KIND_LABELS: Readonly<Record<RefKind, string>> = {
  default: "デフォルトブランチ",
  "latest-tag": "最新タグ",
  "previous-tag": "1つ前のタグ",
  name: "名前を指定",
}

const REF_KIND_KEYWORDS: Readonly<Record<RefKind, string | undefined>> = {
  default: "@default",
  "latest-tag": "@latest-tag",
  "previous-tag": "@previous-tag",
  name: undefined,
}

function isRefKind(value: string): value is RefKind {
  return REF_KINDS.some((kind) => kind === value)
}

function RefField({
  idPrefix,
  title,
  input,
}: {
  idPrefix: string
  title: string
  input: RefInput
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2.5">
      <legend className="mb-2.5 text-sm font-medium">{title}</legend>
      <RadioGroup
        aria-label={`${title}の種類`}
        className="grid gap-2 sm:grid-cols-2"
        value={input.kind}
        onValueChange={(value) => {
          if (isRefKind(value)) input.setKind(value)
        }}
      >
        {REF_KINDS.map((kind) => (
          <Label
            key={kind}
            htmlFor={`${idPrefix}-${kind}`}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 font-normal transition-colors hover:bg-accent/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
          >
            <RadioGroupItem value={kind} id={`${idPrefix}-${kind}`} />
            <span className="flex min-w-0 flex-col">
              <span className="text-sm">{REF_KIND_LABELS[kind]}</span>
              {REF_KIND_KEYWORDS[kind] !== undefined && (
                <span className="font-mono text-xs text-muted-foreground">
                  {REF_KIND_KEYWORDS[kind]}
                </span>
              )}
            </span>
          </Label>
        ))}
      </RadioGroup>
      {input.kind === "name" && (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${idPrefix}-name-input`} className="font-normal">
            {title}のブランチ名またはタグ名
          </Label>
          <Input
            id={`${idPrefix}-name-input`}
            type="text"
            className="max-w-80 font-mono"
            value={input.name}
            onChange={(event) => input.setName(event.target.value)}
            placeholder="例: release/2026-07"
            autoComplete="off"
            spellCheck={false}
          />
          {input.error !== undefined && (
            <p className="text-xs text-destructive">{input.error}</p>
          )}
        </div>
      )}
    </fieldset>
  )
}

function DiffForm({ state }: { state: ReadyState }) {
  const loading = state.report.status === "loading"

  return (
    <form
      className="rounded-xl border bg-card text-card-foreground"
      aria-label="差分レポートの条件"
      onSubmit={(event) => {
        event.preventDefault()
        if (state.canBuildReport) state.buildReport()
      }}
    >
      <div className="grid gap-6 p-4 md:grid-cols-2 md:p-5">
        <RefField idPrefix="diff-base" title="比較元" input={state.base} />
        <RefField idPrefix="diff-head" title="比較先" input={state.head} />
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t px-4 py-3 md:px-5">
        <p className="text-xs text-muted-foreground">
          比較先が比較元より先に持つコミットを一覧します。タグの指定は、リポジトリごとに
          semver として解釈できるタグから決めます。
        </p>
        {state.selection.blockedReason !== undefined && (
          <SelectionBlockedNote reason={state.selection.blockedReason} />
        )}
        <Button
          type="submit"
          variant={state.report.status === "ready" ? "outline" : "default"}
          className="ml-auto"
          disabled={!state.canBuildReport}
        >
          {loading && (
            <Loader2Icon className="animate-spin" aria-hidden="true" />
          )}
          {loading ? "取得中…" : "レポートを作成"}
        </Button>
      </div>
    </form>
  )
}

function countRows(outcomes: readonly BulkOutcome<DiffRow>[]) {
  const counts = { changed: 0, unchanged: 0, unavailable: 0, failed: 0 }
  for (const outcome of outcomes) {
    if (outcome.status === "rejected") counts.failed += 1
    else counts[outcome.value.status] += 1
  }
  return counts
}

function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function CommitList({
  row,
}: {
  row: Extract<DiffRow, { status: "changed" | "unchanged" }>
}) {
  const { comparison } = row
  const omitted = comparison.total - comparison.commits.length

  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {comparison.commits.map((commit) => (
        <li
          key={commit.sha}
          className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5"
        >
          <span className="font-mono text-xs text-muted-foreground">
            {shortSha(commit.sha)}
          </span>
          <span className="min-w-0 break-words">{commit.title}</span>
          <span className="text-xs text-muted-foreground">
            {commit.author} ・{" "}
            <span className="tabular-nums">
              {formatDateTime(commit.committedAt)}
            </span>
          </span>
        </li>
      ))}
      {omitted > 0 && (
        <li className="text-xs text-muted-foreground">
          ほか <span className="tabular-nums">{omitted}</span> 件
        </li>
      )}
    </ul>
  )
}

function ReportRows({
  outcome,
  open,
  onToggle,
}: {
  outcome: BulkOutcome<DiffRow>
  open: boolean
  onToggle: () => void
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
  const expandable = row.status === "changed"
  const range = `${row.base ?? "-"} → ${row.head ?? "-"}`
  const webUrl =
    row.status === "unavailable" ? undefined : row.comparison.webUrl

  return (
    <>
      <TableRow
        className={cn(row.status !== "changed" && "text-muted-foreground")}
      >
        <TableCell className="pl-4 max-sm:whitespace-normal">
          <span className="flex flex-col gap-1">
            <span className="flex items-center gap-1.5">
              {expandable ? (
                <button
                  type="button"
                  className="-ml-1 flex size-6 flex-none items-center justify-center rounded-md outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  aria-expanded={open}
                  aria-label={`${path} のコミットを${open ? "閉じる" : "開く"}`}
                  onClick={onToggle}
                >
                  <ChevronRightIcon
                    className={cn(
                      "size-4 transition-transform motion-reduce:transition-none",
                      open && "rotate-90",
                    )}
                    aria-hidden="true"
                  />
                </button>
              ) : (
                <span className="size-5 flex-none" aria-hidden="true" />
              )}
              <span
                className={cn(row.status === "changed" && "text-foreground")}
              >
                <RepositoryName path={path} />
              </span>
            </span>
            <span className="pl-6 sm:hidden">
              <DiffStatus row={row} />
            </span>
          </span>
        </TableCell>
        <TableCell className="font-mono text-[13px] max-sm:whitespace-normal max-sm:break-words">
          {webUrl === undefined ? (
            range
          ) : (
            <a
              href={webUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-sm underline decoration-border underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {range}
            </a>
          )}
        </TableCell>
        <TableCell className="tabular-nums">
          {row.status === "unavailable" ? "-" : row.comparison.total}
        </TableCell>
        <TableCell className="max-sm:hidden">
          <DiffStatus row={row} />
        </TableCell>
      </TableRow>
      {row.status === "changed" && open && (
        <TableRow className="hover:bg-transparent">
          <TableCell
            colSpan={4}
            className="bg-muted/30 py-3 pl-10 whitespace-normal"
          >
            <CommitList row={row} />
          </TableCell>
        </TableRow>
      )}
    </>
  )
}

function ReportToolbar({
  state,
  counts,
}: {
  state: ReadyState
  counts: ReturnType<typeof countRows>
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3">
      <h2 className="text-sm font-semibold">レポート</h2>
      <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <div className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-success" aria-hidden="true" />
          <dt className="text-muted-foreground">差分あり</dt>
          <dd className="font-semibold tabular-nums">{counts.changed}</dd>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className="size-2 rounded-full bg-muted-foreground/60"
            aria-hidden="true"
          />
          <dt className="text-muted-foreground">差分なし</dt>
          <dd className="font-semibold tabular-nums">{counts.unchanged}</dd>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-warning" aria-hidden="true" />
          <dt className="text-muted-foreground">比較できない</dt>
          <dd className="font-semibold tabular-nums">{counts.unavailable}</dd>
        </div>
        {counts.failed > 0 && (
          <div className="flex items-center gap-1.5">
            <span
              className="size-2 rounded-full bg-destructive"
              aria-hidden="true"
            />
            <dt className="text-muted-foreground">取得失敗</dt>
            <dd className="font-semibold text-destructive tabular-nums">
              {counts.failed}
            </dd>
          </div>
        )}
      </dl>
      <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex items-center gap-2">
          <Checkbox
            id="diff-changed-only"
            checked={state.changedOnly}
            onCheckedChange={(checked) =>
              state.setChangedOnly(checked === true)
            }
          />
          <Label htmlFor="diff-changed-only" className="font-normal">
            差分ありだけを表示
          </Label>
        </div>
        <Button variant="outline" size="sm" onClick={state.copyMarkdown}>
          <ClipboardCopyIcon aria-hidden="true" />
          Markdown をコピー
        </Button>
        <Button variant="outline" size="sm" onClick={state.downloadMarkdown}>
          <DownloadIcon aria-hidden="true" />
          Markdown をダウンロード
        </Button>
        <Button variant="outline" size="sm" onClick={state.downloadCsv}>
          <DownloadIcon aria-hidden="true" />
          CSV をダウンロード
        </Button>
        {state.copyStatus !== "idle" && (
          <p
            role="status"
            className={cn(
              "text-xs",
              state.copyStatus === "copied"
                ? "text-success"
                : "text-destructive",
            )}
          >
            {state.copyStatus === "copied"
              ? "コピーしました"
              : "コピーできませんでした"}
          </p>
        )}
      </div>
    </div>
  )
}

function ReportSection({ state }: { state: ReadyState }) {
  const { report } = state

  switch (report.status) {
    case "idle":
      return (
        <ReportFrame>
          <Empty className="py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <GitCompareIcon aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>まだレポートがありません</EmptyTitle>
              <EmptyDescription>
                上で比較元と比較先を決めて「レポートを作成」を押すと、リポジトリごとのコミットがここに並びます。
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </ReportFrame>
      )
    case "loading":
      return (
        <ReportFrame>
          <PreviewPlaceholder status="loading" />
        </ReportFrame>
      )
    case "error":
      return (
        <ReportFrame>
          <PreviewPlaceholder
            status="error"
            message={report.message}
            onRetry={state.buildReport}
          />
        </ReportFrame>
      )
    case "empty":
      return (
        <ReportFrame>
          <PreviewPlaceholder status="empty" />
        </ReportFrame>
      )
    case "ready":
      return (
        <ReportFrame>
          <ReportToolbar
            state={state}
            counts={countRows(report.report.outcomes)}
          />
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[30%] pl-4">リポジトリ</TableHead>
                <TableHead className="w-[26%]">比較元 → 比較先</TableHead>
                <TableHead className="w-[12%]">コミット数</TableHead>
                <TableHead className="max-sm:hidden">状態</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.visibleOutcomes.map((outcome) => {
                const path = repositoryPath(outcome.repository)
                return (
                  <ReportRows
                    key={path}
                    outcome={outcome}
                    open={state.isOpen(path)}
                    onToggle={() => state.toggleOpen(path)}
                  />
                )
              })}
              <OutsideRows
                repositories={state.selection.outside}
                columnCount={4}
              />
            </TableBody>
          </Table>
        </ReportFrame>
      )
  }
}

function ReportFrame({ children }: { children: ReactNode }) {
  return (
    <section
      className="rounded-xl border bg-card text-card-foreground shadow-xs"
      aria-label="差分レポート"
    >
      {children}
    </section>
  )
}

function DiffBody({ state }: { state: DiffPageState }) {
  switch (state.status) {
    case "connection-required":
    case "namespace-required":
      return <PreconditionNotice status={state.status} />
    case "ready":
      return (
        <>
          <DiffForm state={state} />
          <ReportSection state={state} />
        </>
      )
  }
}

export function PresentationalDiffPage({ state }: PresentationalDiffPageProps) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="差分レポート"
        lead="選択中の Namespace のリポジトリで、2つの ref の間のコミットを一覧します。未リリースの変更の確認と、リリースノートの下書きに使えます。"
      />

      <DiffBody state={state} />
    </div>
  )
}
