import { CheckCircle2Icon, XCircleIcon } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { PreviousRunResultRow } from "../../../features/writeOperation"
import { ExternalLink } from "../ExternalLink"

export interface PreviousRunResultTableProps {
  rows: readonly PreviousRunResultRow[]
}

function ResultRow({ row }: { row: PreviousRunResultRow }) {
  return (
    <TableRow className="max-sm:flex max-sm:flex-wrap max-sm:items-start max-sm:gap-x-3">
      <TableCell className="font-mono text-[13px] max-sm:w-full max-sm:pb-0">
        {row.repository}
      </TableCell>
      <TableCell className="max-sm:pt-1">
        {row.succeeded ? (
          <span className="inline-flex items-center gap-1.5 text-success">
            <CheckCircle2Icon className="size-4" aria-hidden="true" />
            成功
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-destructive">
            <XCircleIcon className="size-4" aria-hidden="true" />
            失敗
          </span>
        )}
      </TableCell>
      <TableCell className="max-sm:min-w-0 max-sm:flex-1 max-sm:pt-1 max-sm:whitespace-normal sm:w-1/2 sm:max-w-0">
        {row.succeeded ? (
          row.artifactUrl === undefined ? (
            <span className="font-mono text-[13px] max-sm:break-all">
              {row.artifactName}
            </span>
          ) : (
            <ExternalLink
              href={row.artifactUrl}
              className="font-mono text-[13px] max-sm:break-all"
            >
              {row.artifactName}
            </ExternalLink>
          )
        ) : (
          <span
            className="block text-destructive max-sm:break-words sm:truncate"
            title={row.reason}
          >
            {row.reason}
          </span>
        )}
      </TableCell>
    </TableRow>
  )
}

/** 実行1回分の、リポジトリごとの結果の表。`sm` 未満では結果と内容・理由をリポジトリ名の下に重ねる。 */
export function PreviousRunResultTable({ rows }: PreviousRunResultTableProps) {
  return (
    <Table>
      <TableHeader className="max-sm:hidden">
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-4">リポジトリ</TableHead>
          <TableHead>結果</TableHead>
          <TableHead>内容 / 失敗の理由</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="[&_td:first-child]:pl-4">
        {rows.map((row) => (
          <ResultRow key={row.repository} row={row} />
        ))}
      </TableBody>
    </Table>
  )
}
