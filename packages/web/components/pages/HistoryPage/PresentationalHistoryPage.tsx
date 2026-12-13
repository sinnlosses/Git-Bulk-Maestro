import { WRITE_OPERATION_LABELS } from "@git-bulk-maestro/core"
import { ChevronRightIcon, DownloadIcon, HistoryIcon } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { InfoHint } from "../../layouts/InfoHint"
import { PageHeader } from "../../layouts/PageHeader"
import { PreviousRunResultTable } from "../../layouts/PreviousRunResultTable"
import type { HistoryListRow, HistoryPageState } from "./hooks/useHistoryPage"

export interface PresentationalHistoryPageProps {
  state: HistoryPageState
}

type ReadyState = Extract<HistoryPageState, { status: "ready" }>

function EmptyHistory() {
  return (
    <Empty className="py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <HistoryIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>実行履歴がありません</EmptyTitle>
        <EmptyDescription>
          書き込み操作を実行すると、ここに記録されます。記録される操作は
          {Object.values(WRITE_OPERATION_LABELS).join("、")}です。
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

function HistoryItem({
  item,
  exportOne,
}: {
  item: HistoryListRow
  exportOne: (id: string) => void
}) {
  const startedAt = item.startedAt.toLocaleString("ja-JP")

  return (
    <li className="rounded-xl border bg-card text-card-foreground">
      <Collapsible>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className="group"
              aria-label={`${item.operationLabel} ${startedAt} のリポジトリごとの結果を開く`}
            >
              <ChevronRightIcon
                className="transition-transform duration-200 group-data-[state=open]:rotate-90"
                aria-hidden="true"
              />
            </Button>
          </CollapsibleTrigger>
          <h2 className="text-sm font-semibold">{item.operationLabel}</h2>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground tabular-nums">
            <time dateTime={item.startedAt.toISOString()}>{startedAt}</time>
            <span>{item.namespaces.join("、")}</span>
            <span>対象 {item.targetCount} 件</span>
            <span className="text-success">成功 {item.succeededCount} 件</span>
            <span
              className={item.failedCount > 0 ? "text-destructive" : undefined}
            >
              失敗 {item.failedCount} 件
            </span>
          </p>
          <div className="ml-auto flex flex-wrap items-center gap-1">
            {item.operationHref !== undefined && (
              <Button variant="ghost" size="sm" asChild>
                <Link href={item.operationHref}>
                  {item.operationLabel}の画面を開く
                </Link>
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => exportOne(item.id)}
            >
              <DownloadIcon aria-hidden="true" />
              この実行を JSON で書き出す
            </Button>
          </div>
        </div>
        <CollapsibleContent className="border-t">
          <PreviousRunResultTable rows={item.rows} />
        </CollapsibleContent>
      </Collapsible>
    </li>
  )
}

function HistoryList({ state }: { state: ReadyState }) {
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3" aria-label="実行の一覧">
        {state.items.map((item) => (
          <HistoryItem key={item.id} item={item} exportOne={state.exportOne} />
        ))}
      </ul>
    </div>
  )
}

export function PresentationalHistoryPage({
  state,
}: PresentationalHistoryPageProps) {
  const empty = state.status === "ready" && state.items.length === 0

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="実行履歴"
        actions={
          state.status === "ready" && (
            <>
              <InfoHint label="実行履歴の保持について">
                直近30日の実行を保持し、30日を超えたものは自動で削除されます。残したいものは
                JSON
                で書き出してください。失敗分のみの再実行は、操作の画面の「前回の実行」から行います。
              </InfoHint>
              <Button
                variant="outline"
                size="sm"
                disabled={empty}
                onClick={state.exportAll}
              >
                <DownloadIcon aria-hidden="true" />
                全件を JSON で書き出す
              </Button>
            </>
          )
        }
      />
      {state.status === "ready" &&
        (empty ? <EmptyHistory /> : <HistoryList state={state} />)}
    </div>
  )
}
