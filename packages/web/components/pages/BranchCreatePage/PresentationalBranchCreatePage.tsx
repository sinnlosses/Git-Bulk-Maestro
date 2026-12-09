import type { BranchPreviewRow, BulkOutcome } from "@git-bulk-maestro/core"
import {
  describeBranchPrecheck,
  isBranchCreationTarget,
  repositoryPath,
} from "@git-bulk-maestro/core"
import {
  GitBranchIcon,
  InfoIcon,
  Loader2Icon,
  RotateCwIcon,
  XCircleIcon,
} from "lucide-react"
import type { ReactNode } from "react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { PageHeader } from "../../layouts/PageHeader"
import { PreconditionNotice } from "../../layouts/PreconditionNotice"
import { PreviousRunPanel } from "../../layouts/PreviousRunPanel"
import {
  BRANCH_CREATE_OPERATION_LABEL,
  BRANCH_NAME_MODE_OPTIONS,
  type BranchCreatePageState,
  type BranchNameMode,
  DATE_FORMAT_OPTIONS,
  DATETIME_FORMAT_OPTIONS,
  isDateFormat,
  isDateTimeFormat,
} from "./hooks/useBranchCreatePage"

export interface PresentationalBranchCreatePageProps {
  state: BranchCreatePageState
}

type ReadyState = Extract<BranchCreatePageState, { status: "ready" }>

const PLACEHOLDERS = [
  { name: "{date}", description: "プレビュー作成時点の日付" },
  { name: "{datetime}", description: "プレビュー作成時点の日時" },
  { name: "{repo}", description: "リポジトリ名" },
  { name: "{namespace}", description: "Namespace のパス" },
] as const

const MODE_LABEL: Readonly<Record<BranchNameMode, string>> = {
  pattern: "パターン",
  individual: "個別入力",
}

function isBranchNameMode(value: string): value is BranchNameMode {
  return (BRANCH_NAME_MODE_OPTIONS as readonly string[]).includes(value)
}

function TargetBadge({ target }: { target: boolean }) {
  return target ? (
    <Badge>対象</Badge>
  ) : (
    <Badge variant="outline" className="text-muted-foreground">
      対象外
    </Badge>
  )
}

function PreviewRow({
  outcome,
  mode,
  individualValue,
  onChangeIndividualValue,
}: {
  outcome: BulkOutcome<BranchPreviewRow>
  mode: BranchNameMode
  individualValue: string
  onChangeIndividualValue: (value: string) => void
}) {
  const path = repositoryPath(outcome.repository)

  if (outcome.status === "rejected") {
    return (
      <TableRow>
        <TableCell className="font-mono">{path}</TableCell>
        <TableCell className="text-muted-foreground">-</TableCell>
        <TableCell
          className="max-w-xs truncate text-destructive"
          title={outcome.reason}
        >
          取得失敗: {outcome.reason}
        </TableCell>
      </TableRow>
    )
  }

  const row = outcome.value
  return (
    <TableRow>
      <TableCell className="font-mono">{path}</TableCell>
      <TableCell className="font-mono">
        {mode === "individual" ? (
          <Input
            className="h-8 min-w-48 bg-background font-mono"
            type="text"
            value={individualValue}
            onChange={(event) => onChangeIndividualValue(event.target.value)}
            placeholder="ブランチ名を入力"
            aria-label="ブランチ名"
            autoComplete="off"
            spellCheck={false}
          />
        ) : row.newBranchResolution.status === "resolved" ? (
          <span className="font-medium text-primary">
            {row.newBranchResolution.value}
          </span>
        ) : (
          <span className="text-muted-foreground">-</span>
        )}
      </TableCell>
      <TableCell>
        <span className="inline-flex items-center gap-2">
          <span className="text-muted-foreground">
            {describeBranchPrecheck(row.precheck)}
          </span>
          <TargetBadge target={isBranchCreationTarget(row.precheck)} />
        </span>
      </TableCell>
    </TableRow>
  )
}

function PreviewSummary({
  outcomes,
}: {
  outcomes: readonly BulkOutcome<BranchPreviewRow>[]
}) {
  let targetCount = 0
  let excludedCount = 0
  let failedCount = 0
  for (const outcome of outcomes) {
    if (outcome.status === "rejected") failedCount += 1
    else if (isBranchCreationTarget(outcome.value.precheck)) targetCount += 1
    else excludedCount += 1
  }

  return (
    <span className="text-xs text-muted-foreground">
      対象: {targetCount} 件 / 除外: {excludedCount} 件 / 取得失敗:{" "}
      {failedCount} 件
    </span>
  )
}

// 実行の進行状況と結果は画面の隅に常駐する `ExecutionProgress` が担当する。
function PreviewSection({ state }: { state: ReadyState }) {
  const { preview } = state

  switch (preview.status) {
    case "idle":
      return (
        <p className="text-sm text-muted-foreground">
          「プレビューを作成」を押すと、対象リポジトリと作られるブランチ名の一覧を表示します。
        </p>
      )
    case "loading":
      return (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
          取得中…
        </p>
      )
    case "error":
      return (
        <Alert variant="destructive">
          <XCircleIcon aria-hidden="true" />
          <AlertTitle>プレビューの取得に失敗しました</AlertTitle>
          <AlertDescription>
            <p>{preview.message}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={state.buildPreview}
            >
              <RotateCwIcon aria-hidden="true" />
              再試行
            </Button>
          </AlertDescription>
        </Alert>
      )
    case "empty":
      return (
        <p className="text-sm text-muted-foreground">
          リポジトリがありません。
        </p>
      )
    case "ready":
      return (
        <div className="flex flex-col gap-3">
          <div className="rounded-md border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>リポジトリ</TableHead>
                  <TableHead>作成されるブランチ</TableHead>
                  <TableHead>事前チェック</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {preview.report.outcomes.map((outcome) => (
                  <PreviewRow
                    key={repositoryPath(outcome.repository)}
                    outcome={outcome}
                    mode={state.mode}
                    individualValue={
                      state.individualNames[
                        repositoryPath(outcome.repository)
                      ] ?? ""
                    }
                    onChangeIndividualValue={(value) =>
                      state.setIndividualName(outcome.repository, value)
                    }
                  />
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <PreviewSummary outcomes={preview.report.outcomes} />
            <div className="ml-auto flex flex-wrap gap-2.5">
              <Button variant="outline" onClick={state.buildPreview}>
                <RotateCwIcon aria-hidden="true" />
                プレビューを作り直す
              </Button>
              <Button onClick={state.execute} disabled={!state.canExecute}>
                <GitBranchIcon aria-hidden="true" />
                ブランチを作成({state.targetCount} 件)
              </Button>
            </div>
          </div>
          {state.executeNotice !== undefined && (
            <p className="text-right text-sm text-muted-foreground">
              {state.executeNotice}
            </p>
          )}
        </div>
      )
  }
}

function FieldLabel({
  htmlFor,
  children,
  hint,
}: {
  htmlFor?: string
  children: ReactNode
  hint?: string
}) {
  return (
    <Label htmlFor={htmlFor} className="gap-1.5">
      {children}
      {hint !== undefined && (
        <Tooltip>
          <TooltipTrigger asChild>
            <InfoIcon
              className="size-3.5 text-muted-foreground"
              aria-label={hint}
            />
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">{hint}</TooltipContent>
        </Tooltip>
      )}
    </Label>
  )
}

function BranchCreateForm({ state }: { state: ReadyState }) {
  return (
    <Card className="gap-0 py-0 shadow-none">
      <CardContent className="p-5">
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => event.preventDefault()}
        >
          <div className="flex max-w-md flex-col gap-2">
            <FieldLabel
              htmlFor="branch-create-source"
              hint="このブランチの最新コミットから新しいブランチを作ります。元ブランチがないリポジトリでは作成されません"
            >
              元ブランチ
            </FieldLabel>
            <Input
              id="branch-create-source"
              type="text"
              className="bg-background font-mono"
              value={state.source}
              onChange={(event) => state.setSource(event.target.value)}
              placeholder="例: main"
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          <fieldset className="flex flex-col">
            <legend className="mb-2.5 text-sm font-medium">
              ブランチ名の決め方
            </legend>
            <RadioGroup
              className="flex gap-6"
              value={state.mode}
              onValueChange={(value) => {
                if (isBranchNameMode(value)) state.setMode(value)
              }}
            >
              {BRANCH_NAME_MODE_OPTIONS.map((option) => (
                <div key={option} className="flex items-center gap-2">
                  <RadioGroupItem
                    value={option}
                    id={`branch-name-mode-${option}`}
                  />
                  <Label htmlFor={`branch-name-mode-${option}`}>
                    {MODE_LABEL[option]}
                  </Label>
                </div>
              ))}
            </RadioGroup>
          </fieldset>

          {state.mode === "pattern" ? (
            <>
              <div className="flex max-w-md flex-col gap-2">
                <FieldLabel htmlFor="branch-create-pattern">
                  ブランチ名パターン
                </FieldLabel>
                <Input
                  id="branch-create-pattern"
                  type="text"
                  className="bg-background font-mono"
                  value={state.pattern}
                  onChange={(event) => state.setPattern(event.target.value)}
                  placeholder="例: release/{date}"
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>

              <div className="flex flex-col gap-1.5 rounded-md border bg-background p-3.5">
                <span className="text-xs font-medium text-muted-foreground">
                  使えるプレースホルダ
                </span>
                <ul className="grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
                  {PLACEHOLDERS.map((placeholder) => (
                    <li key={placeholder.name}>
                      <code className="rounded bg-muted px-1 py-0.5 font-mono text-primary">
                        {placeholder.name}
                      </code>{" "}
                      <span className="text-muted-foreground">
                        {placeholder.description}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap gap-5">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="branch-create-date-format">
                    {"{date} の書式"}
                  </Label>
                  <Select
                    value={state.dateFormat}
                    onValueChange={(value) => {
                      if (isDateFormat(value)) state.setDateFormat(value)
                    }}
                  >
                    <SelectTrigger
                      id="branch-create-date-format"
                      className="w-48 bg-background font-mono"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DATE_FORMAT_OPTIONS.map((option) => (
                        <SelectItem
                          key={option}
                          value={option}
                          className="font-mono"
                        >
                          {option}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="branch-create-datetime-format">
                    {"{datetime} の書式"}
                  </Label>
                  <Select
                    value={state.datetimeFormat}
                    onValueChange={(value) => {
                      if (isDateTimeFormat(value))
                        state.setDatetimeFormat(value)
                    }}
                  >
                    <SelectTrigger
                      id="branch-create-datetime-format"
                      className="w-48 bg-background font-mono"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DATETIME_FORMAT_OPTIONS.map((option) => (
                        <SelectItem
                          key={option}
                          value={option}
                          className="font-mono"
                        >
                          {option}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              プレビューを作成すると、一覧の行ごとにブランチ名の入力欄が表示されます。
            </p>
          )}

          <div>
            <Button
              type="button"
              onClick={state.buildPreview}
              disabled={!state.canBuildPreview}
            >
              {state.preview.status === "loading" && (
                <Loader2Icon className="animate-spin" aria-hidden="true" />
              )}
              {state.preview.status === "loading"
                ? "取得中…"
                : "プレビューを作成"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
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
          <div>
            <Badge variant="outline" className="font-mono">
              {state.namespace.label}
            </Badge>
          </div>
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
    <div className="flex max-w-5xl flex-col gap-5">
      <PageHeader
        title={BRANCH_CREATE_OPERATION_LABEL}
        lead="元ブランチの最新コミットから、選択中の Namespace のリポジトリにブランチを一括で作成する。プレビューで対象と名前を確かめてから実行し、進行状況とリポジトリごとの結果は画面の隅に出る(実行中も他の画面へ移動できる)。"
      />

      <BranchCreateBody state={state} />
    </div>
  )
}
