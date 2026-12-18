import {
  type BulkOutcome,
  type RepositoryRef,
  type RepositorySummary,
  repositoryPath,
} from "@git-conductor/core"
import type { ReactNode } from "react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { OutsideRows } from "../PreviewSelection"
import { RepositoryName } from "../RepositoryName"
import { RowStatus } from "../RowStatus"

export interface CurrentStateColumn {
  header: string
  /** 列の幅(`w-[30%]` など)や折り返しの指定。 */
  className?: string
  cell: (summary: RepositorySummary) => ReactNode
}

export interface CurrentStateListProps {
  /** 選択中のリポジトリの、一覧の取得結果。一覧の並びで渡す。 */
  rows: readonly BulkOutcome<RepositorySummary>[]
  /** 選択していないリポジトリ。末尾に件数だけを畳んで出す。 */
  outside: readonly RepositoryRef[]
  /** 「リポジトリ」の列のあとに並べる列。 */
  columns: readonly CurrentStateColumn[]
}

/**
 * プレビューを作る前に、プレビューの枠へ出す現状の一覧。リポジトリ一覧の問い合わせが
 * 持つ値だけを、プレビューの表と同じ見た目の表に並べる。
 */
export function CurrentStateList({
  rows,
  outside,
  columns,
}: CurrentStateListProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="w-[30%] pl-4">リポジトリ</TableHead>
          {columns.map((column) => (
            <TableHead key={column.header} className={column.className}>
              {column.header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((outcome) => {
          const path = repositoryPath(outcome.repository)
          if (outcome.status === "rejected") {
            return (
              <TableRow key={path}>
                <TableCell className="pl-4 max-sm:whitespace-normal">
                  <RepositoryName path={path} />
                </TableCell>
                <TableCell
                  colSpan={Math.max(columns.length, 1)}
                  className="max-w-0 max-sm:max-w-none max-sm:whitespace-normal"
                >
                  <RowStatus tone="failed" reason={outcome.reason} />
                </TableCell>
              </TableRow>
            )
          }
          return (
            <TableRow key={path}>
              <TableCell className="pl-4 max-sm:whitespace-normal">
                <RepositoryName path={path} />
              </TableCell>
              {columns.map((column) => (
                <TableCell
                  key={column.header}
                  className={cn(
                    "max-sm:whitespace-normal max-sm:break-all",
                    column.className,
                  )}
                >
                  {column.cell(outcome.value)}
                </TableCell>
              ))}
            </TableRow>
          )
        })}
        <OutsideRows repositories={outside} columnCount={columns.length + 1} />
      </TableBody>
    </Table>
  )
}
