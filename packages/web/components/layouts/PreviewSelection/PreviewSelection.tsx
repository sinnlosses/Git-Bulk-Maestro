"use client"

import { type RepositoryRef, repositoryPath } from "@git-bulk-maestro/core"
import { ChevronRightIcon } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { TableCell, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { useRepositorySelection } from "../../../features/repositorySelection"
import { RepositoryName } from "../RepositoryName"
import { RowStatus } from "../RowStatus"
import { TARGET_PANEL_FILTER_ID, useIsLg } from "../TargetRepositoriesPanel"

const SUMMARY_NAMES = 4
const UNREAD_REASON = "作り直すと事前チェックします"

export type PreviewRowItem<T> =
  | { kind: "outcome"; outcome: T }
  | { kind: "unread"; path: string }

/**
 * プレビューの行に、作成後に選択へ加えたリポジトリの行を、一覧の元の位置で差し込む。
 * 一覧の並びは選択の一覧(`paths`)に従う。
 */
export function interleaveUnread<T>(
  outcomes: readonly T[],
  pathOf: (outcome: T) => string,
  added: readonly string[],
  order: readonly string[],
): PreviewRowItem<T>[] {
  const position = new Map(order.map((path, index) => [path, index]))
  const at = (path: string) => position.get(path) ?? Number.POSITIVE_INFINITY
  const pending = [...added].sort((a, b) => at(a) - at(b))
  const items: PreviewRowItem<T>[] = []
  for (const outcome of outcomes) {
    while (
      pending.length > 0 &&
      at(pending[0] as string) < at(pathOf(outcome))
    ) {
      items.push({ kind: "unread", path: pending.shift() as string })
    }
    items.push({ kind: "outcome", outcome })
  }
  for (const path of pending) items.push({ kind: "unread", path })
  return items
}

/**
 * プレビューを作った後に選択へ加えたリポジトリの行。事前チェックをしていないので、
 * 値の列は「—」にし、状態の列に、作り直すまで対象にならないことを出す。
 * `valueColumns` は、リポジトリと状態の間にある列の数と、その列を畳む幅(`max-sm:hidden`)の指定。
 */
export function UnreadRow({
  path,
  valueColumns,
}: {
  path: string
  valueColumns: readonly { hiddenOnNarrow: boolean }[]
}) {
  return (
    <TableRow className="text-muted-foreground">
      <TableCell className="pl-4 max-sm:whitespace-normal">
        {/* 狭い画面では状態の列を畳み、リポジトリ名の下に重ねる。 */}
        <span className="flex flex-col gap-1">
          <RepositoryName path={path} />
          <span className="sm:hidden">
            <RowStatus tone="unread" reason={UNREAD_REASON} />
          </span>
        </span>
      </TableCell>
      {valueColumns.map((column, index) => (
        <TableCell
          // biome-ignore lint/suspicious/noArrayIndexKey: 列の並びは固定
          key={index}
          className={cn(column.hiddenOnNarrow && "max-sm:hidden")}
        >
          —
        </TableCell>
      ))}
      <TableCell className="max-w-0 max-sm:hidden">
        <RowStatus tone="unread" reason={UNREAD_REASON} />
      </TableCell>
    </TableRow>
  )
}

/**
 * プレビューの末尾の「選択外 n 件」。畳んで件数と名前の頭だけを見せ、開くと1件ずつ出す。
 * 「対象の選択を変更」は、広い幅では固定パネルの絞り込みの欄へフォーカスを移し、
 * 狭い幅では要約のシートを開く。
 */
export function OutsideRows({
  repositories,
  columnCount,
}: {
  repositories: readonly RepositoryRef[]
  columnCount: number
}) {
  const [expanded, setExpanded] = useState(false)
  const { setPanelOpen, setPanelView } = useRepositorySelection()
  const isLg = useIsLg()

  if (repositories.length === 0) return null

  const names = repositories.map((repository) => repository.name)
  const listed = names.slice(0, SUMMARY_NAMES).join(" · ")
  const rest = names.length - SUMMARY_NAMES

  return (
    <>
      <TableRow className="text-muted-foreground">
        <TableCell colSpan={columnCount} className="px-4">
          <span className="flex items-center gap-3">
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-2 rounded-md text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
            >
              <ChevronRightIcon
                className={cn(
                  "size-4 flex-none transition-transform motion-reduce:transition-none",
                  expanded && "rotate-90",
                )}
                aria-hidden="true"
              />
              <span className="flex-none">選択外 {repositories.length} 件</span>
              {!expanded && (
                <span className="min-w-0 truncate font-mono text-xs max-sm:hidden">
                  {listed}
                  {rest > 0 && ` ほか ${rest} 件`}
                </span>
              )}
            </button>
            <Button
              variant="ghost"
              size="xs"
              className="flex-none"
              onClick={() => {
                if (!isLg) {
                  setPanelOpen(true)
                  return
                }
                setPanelView("repositories")
                requestAnimationFrame(() =>
                  document.getElementById(TARGET_PANEL_FILTER_ID)?.focus(),
                )
              }}
            >
              対象の選択を変更
            </Button>
          </span>
        </TableCell>
      </TableRow>
      {expanded &&
        repositories.map((repository) => (
          <TableRow
            key={repositoryPath(repository)}
            className="text-muted-foreground"
          >
            <TableCell className="pl-10">
              <RepositoryName path={repositoryPath(repository)} />
            </TableCell>
            <TableCell colSpan={columnCount - 1}>
              <RowStatus tone="outside" />
            </TableCell>
          </TableRow>
        ))}
    </>
  )
}

/** 実行バーの2行目。作らないものの内訳(選択外と対象外)。どちらも 0 件なら何も出さない。 */
export function ExcludedNote({
  outside,
  excluded,
  verb,
}: {
  outside: number
  excluded: number
  /** 「作成しません」のように、実行しない旨の動詞。 */
  verb: string
}) {
  const parts: string[] = []
  if (outside > 0) parts.push(`選択外 ${outside} 件`)
  if (excluded > 0) parts.push(`対象外 ${excluded} 件`)
  if (parts.length === 0) return null
  return (
    <span className="block text-xs text-muted-foreground">
      {parts.join("と、")}には{verb}。
    </span>
  )
}

/** プレビューを作れない理由。 */
export function SelectionBlockedNote({ reason }: { reason: string }) {
  return (
    <p className="text-xs text-warning" role="status">
      {reason}
    </p>
  )
}
