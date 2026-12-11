import {
  type BulkOutcome,
  type RefSearchMode,
  type RefSearchRow,
  type RefSearchType,
  repositoryPath,
  shortSha,
} from "@git-bulk-maestro/core"
import { Loader2Icon, SearchIcon } from "lucide-react"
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
import { PageHeader } from "../../layouts/PageHeader"
import { PreconditionNotice } from "../../layouts/PreconditionNotice"
import { PreviewPlaceholder } from "../../layouts/PreviewPlaceholder"
import {
  OutsideRows,
  SelectionBlockedNote,
} from "../../layouts/PreviewSelection"
import { RefSearchStatus } from "../../layouts/RefSearchStatus"
import { RepositoryName } from "../../layouts/RepositoryName"
import {
  SEARCH_MODES,
  SEARCH_TYPES,
  type SearchPageState,
} from "./hooks/useSearchPage"

export interface PresentationalSearchPageProps {
  state: SearchPageState
}

type ReadyState = Extract<SearchPageState, { status: "ready" }>

const TYPE_LABELS: Readonly<Record<RefSearchType, string>> = {
  all: "ブランチとタグ",
  branch: "ブランチ",
  tag: "タグ",
}

const MODE_LABELS: Readonly<Record<RefSearchMode, string>> = {
  partial: "部分一致",
  regex: "正規表現",
}

const MODE_HINTS: Readonly<Record<RefSearchMode, string>> = {
  partial: "大文字と小文字を区別しない",
  regex: "JavaScript の構文",
}

function isType(value: string): value is RefSearchType {
  return SEARCH_TYPES.some((type) => type === value)
}

function isMode(value: string): value is RefSearchMode {
  return SEARCH_MODES.some((mode) => mode === value)
}

function ChoiceLabel({
  id,
  value,
  label,
  hint,
}: {
  id: string
  value: string
  label: string
  hint?: string
}) {
  return (
    <Label
      htmlFor={id}
      className="flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 font-normal transition-colors hover:bg-accent/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
    >
      <RadioGroupItem value={value} id={id} />
      <span className="flex min-w-0 flex-col">
        <span className="text-sm">{label}</span>
        {hint !== undefined && (
          <span className="text-xs text-muted-foreground">{hint}</span>
        )}
      </span>
    </Label>
  )
}

function SearchForm({ state }: { state: ReadyState }) {
  const loading = state.result.status === "loading"
  const errorId = "search-query-error"

  return (
    <form
      className="rounded-xl border bg-card text-card-foreground"
      aria-label="検索の条件"
      onSubmit={(event) => {
        event.preventDefault()
        if (state.canSearch) state.search()
      }}
    >
      <div className="flex flex-col gap-6 p-4 md:p-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="search-query">検索語</Label>
          <Input
            id="search-query"
            type="text"
            className="max-w-xl font-mono"
            value={state.query}
            onChange={(event) => state.setQuery(event.target.value)}
            placeholder="例: release/2026-07"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={state.queryError !== undefined}
            aria-describedby={
              state.queryError === undefined ? undefined : errorId
            }
          />
          {state.queryError !== undefined && (
            <p id={errorId} role="alert" className="text-xs text-destructive">
              {state.queryError}
            </p>
          )}
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <fieldset className="flex min-w-0 flex-col gap-2.5">
            <legend className="mb-2.5 text-sm font-medium">種別</legend>
            <RadioGroup
              aria-label="種別"
              className="grid gap-2 sm:grid-cols-3"
              value={state.type}
              onValueChange={(value) => {
                if (isType(value)) state.setType(value)
              }}
            >
              {SEARCH_TYPES.map((type) => (
                <ChoiceLabel
                  key={type}
                  id={`search-type-${type}`}
                  value={type}
                  label={TYPE_LABELS[type]}
                />
              ))}
            </RadioGroup>
          </fieldset>
          <fieldset className="flex min-w-0 flex-col gap-2.5">
            <legend className="mb-2.5 text-sm font-medium">照合方法</legend>
            <RadioGroup
              aria-label="照合方法"
              className="grid gap-2 sm:grid-cols-2"
              value={state.mode}
              onValueChange={(value) => {
                if (isMode(value)) state.setMode(value)
              }}
            >
              {SEARCH_MODES.map((mode) => (
                <ChoiceLabel
                  key={mode}
                  id={`search-mode-${mode}`}
                  value={mode}
                  label={MODE_LABELS[mode]}
                  hint={MODE_HINTS[mode]}
                />
              ))}
            </RadioGroup>
          </fieldset>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t px-4 py-3 md:px-5">
        <p className="text-xs text-muted-foreground">
          名前の一部に一致すれば当たりです。ブランチとタグは、種別ごとに1リポジトリあたり最大
          1,000 件まで取得します。
        </p>
        {state.selection.blockedReason !== undefined && (
          <SelectionBlockedNote reason={state.selection.blockedReason} />
        )}
        <Button
          type="submit"
          variant={state.result.status === "ready" ? "outline" : "default"}
          className="ml-auto"
          disabled={!state.canSearch}
        >
          {loading && (
            <Loader2Icon className="animate-spin" aria-hidden="true" />
          )}
          {loading ? "検索中…" : "検索"}
        </Button>
      </div>
    </form>
  )
}

function countRows(outcomes: readonly BulkOutcome<RefSearchRow>[]) {
  const counts = { matched: 0, unmatched: 0, failed: 0 }
  for (const outcome of outcomes) {
    if (outcome.status === "rejected") counts.failed += 1
    else counts[outcome.value.status] += 1
  }
  return counts
}

function MatchList({ row }: { row: RefSearchRow }) {
  if (row.matches.length === 0) {
    return <span className="text-muted-foreground">-</span>
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {row.matches.map((match) => (
        <li
          key={`${match.kind}:${match.name}`}
          className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5"
        >
          <span className="w-14 flex-none text-xs text-muted-foreground">
            {match.kind === "branch" ? "ブランチ" : "タグ"}
          </span>
          {match.webUrl === undefined ? (
            <span className="min-w-0 font-mono text-[13px] break-all">
              {match.name}
            </span>
          ) : (
            <a
              href={match.webUrl}
              target="_blank"
              rel="noreferrer"
              className="min-w-0 rounded-sm font-mono text-[13px] break-all underline decoration-border underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {match.name}
            </a>
          )}
          <span className="font-mono text-xs text-muted-foreground">
            {shortSha(match.commitSha)}
          </span>
        </li>
      ))}
    </ul>
  )
}

function ResultRow({ outcome }: { outcome: BulkOutcome<RefSearchRow> }) {
  const path = repositoryPath(outcome.repository)
  const matched =
    outcome.status === "fulfilled" && outcome.value.matches.length > 0

  return (
    <TableRow>
      <TableCell className="pl-4 align-top max-sm:whitespace-normal">
        <span className="flex flex-col gap-1">
          <span className={cn(!matched && "text-muted-foreground")}>
            <RepositoryName path={path} />
          </span>
          <span className="sm:hidden">
            <RefSearchStatus outcome={outcome} />
          </span>
        </span>
      </TableCell>
      <TableCell className="align-top max-sm:hidden">
        <RefSearchStatus outcome={outcome} />
      </TableCell>
      <TableCell className="align-top whitespace-normal">
        {outcome.status === "fulfilled" ? (
          <MatchList row={outcome.value} />
        ) : (
          <span className="text-muted-foreground">-</span>
        )}
      </TableCell>
    </TableRow>
  )
}

function ResultToolbar({
  state,
  counts,
}: {
  state: ReadyState
  counts: ReturnType<typeof countRows>
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3">
      <h2 className="text-sm font-semibold">検索結果</h2>
      <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <div className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-success" aria-hidden="true" />
          <dt className="text-muted-foreground">一致あり</dt>
          <dd className="font-semibold tabular-nums">{counts.matched}</dd>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className="size-2 rounded-full bg-muted-foreground/60"
            aria-hidden="true"
          />
          <dt className="text-muted-foreground">一致なし</dt>
          <dd className="font-semibold tabular-nums">{counts.unmatched}</dd>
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
      <div className="ml-auto flex items-center gap-2">
        <Checkbox
          id="search-matched-only"
          checked={state.matchedOnly}
          onCheckedChange={(checked) => state.setMatchedOnly(checked === true)}
        />
        <Label htmlFor="search-matched-only" className="font-normal">
          一致ありだけを表示
        </Label>
      </div>
    </div>
  )
}

function ResultFrame({ children }: { children: ReactNode }) {
  return (
    <section
      className="rounded-xl border bg-card text-card-foreground shadow-xs"
      aria-label="検索結果"
    >
      {children}
    </section>
  )
}

function ResultSection({ state }: { state: ReadyState }) {
  const { result } = state

  switch (result.status) {
    case "idle":
      return (
        <ResultFrame>
          <Empty className="py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SearchIcon aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>まだ検索結果がありません</EmptyTitle>
              <EmptyDescription>
                上で検索語を入れて「検索」を押すと、リポジトリごとに一致した ref
                がここに並びます。
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </ResultFrame>
      )
    case "loading":
      return (
        <ResultFrame>
          <PreviewPlaceholder status="loading" />
        </ResultFrame>
      )
    case "error":
      return (
        <ResultFrame>
          <PreviewPlaceholder
            status="error"
            message={result.message}
            onRetry={state.search}
          />
        </ResultFrame>
      )
    case "empty":
      return (
        <ResultFrame>
          <PreviewPlaceholder status="empty" />
        </ResultFrame>
      )
    case "ready":
      return (
        <ResultFrame>
          <ResultToolbar
            state={state}
            counts={countRows(result.report.outcomes)}
          />
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[30%] pl-4">リポジトリ</TableHead>
                <TableHead className="w-[30%] max-sm:hidden">状態</TableHead>
                <TableHead>一致した ref</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.visibleOutcomes.map((outcome) => (
                <ResultRow
                  key={repositoryPath(outcome.repository)}
                  outcome={outcome}
                />
              ))}
              <OutsideRows
                repositories={state.selection.outside}
                columnCount={3}
              />
            </TableBody>
          </Table>
        </ResultFrame>
      )
  }
}

function SearchBody({ state }: { state: SearchPageState }) {
  switch (state.status) {
    case "connection-required":
    case "namespace-required":
      return <PreconditionNotice status={state.status} />
    case "ready":
      return (
        <>
          <SearchForm state={state} />
          <ResultSection state={state} />
        </>
      )
  }
}

export function PresentationalSearchPage({
  state,
}: PresentationalSearchPageProps) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="ブランチ・タグ検索"
        lead="選択中の Namespace のリポジトリで、名前からブランチとタグを探します。ある・無いの確認に使えます。"
      />

      <SearchBody state={state} />
    </div>
  )
}
