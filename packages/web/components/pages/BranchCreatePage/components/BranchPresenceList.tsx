"use client"

import { REF_LIST_LIMIT } from "@git-conductor/core"
import { ChevronRightIcon } from "lucide-react"
import { Fragment, useState } from "react"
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
import type { BranchPresence } from "../../../../features/branchList"
import { RepositoryName } from "../../../layouts/RepositoryName"

export interface BranchPresenceListProps {
  presence: BranchPresence
}

function matchesFilter(name: string, filter: string): boolean {
  return name.toLowerCase().includes(filter.trim().toLowerCase())
}

/** プレビュー前に出す、選択中のリポジトリのブランチ名ごとの在りか。 */
export function BranchPresenceList({ presence }: BranchPresenceListProps) {
  const [filter, setFilter] = useState("")
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set())

  const { loadedCount, totalCount, failed, truncated } = presence
  const settledCount = loadedCount + failed.length
  const rows = presence.rows.filter((row) => matchesFilter(row.name, filter))

  const toggle = (name: string) =>
    setOpened((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-2 border-b px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Label htmlFor="branch-presence-filter">ブランチ名で絞り込み</Label>
          <Input
            id="branch-presence-filter"
            type="search"
            className="h-8 max-w-64 font-mono text-[13px]"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="例: release"
            autoComplete="off"
            spellCheck={false}
          />
          {settledCount < totalCount && (
            <span
              className="text-sm text-muted-foreground tabular-nums"
              role="status"
            >
              {totalCount} 件中 {settledCount} 件を取得済み
            </span>
          )}
        </div>
        {failed.length > 0 && (
          <div className="flex flex-col gap-1 text-sm text-destructive">
            <span>
              {failed.length} 件のリポジトリのブランチを取得できません
            </span>
            <ul className="flex flex-col gap-0.5">
              {failed.map((item) => (
                <li key={item.path} className="break-words">
                  <span className="font-mono text-[13px] break-all">
                    {item.path}
                  </span>
                  : {item.reason}
                </li>
              ))}
            </ul>
          </div>
        )}
        {truncated.length > 0 && (
          <div className="flex flex-col gap-0.5 text-sm text-warning">
            <span>
              上限の {REF_LIST_LIMIT.toLocaleString("en-US")}{" "}
              件に達したため、結果は一部です
            </span>
            <ul className="flex flex-col gap-0.5">
              {truncated.map((path) => (
                <li key={path} className="font-mono text-[13px] break-all">
                  {path}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4">ブランチ</TableHead>
            <TableHead className="w-28 text-right">ある件数</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={2}
                className="pl-4 text-muted-foreground whitespace-normal"
              >
                {settledCount < totalCount
                  ? "取得中です"
                  : "該当するブランチはありません"}
              </TableCell>
            </TableRow>
          )}
          {rows.map((row) => {
            const expandable = row.missing.length > 0
            const open = expandable && opened.has(row.name)
            return (
              <Fragment key={row.name}>
                <TableRow>
                  <TableCell className="pl-4 whitespace-normal">
                    {expandable ? (
                      <button
                        type="button"
                        className="flex items-start gap-1.5 text-left font-mono text-[13px] break-all"
                        aria-expanded={open}
                        onClick={() => toggle(row.name)}
                      >
                        <ChevronRightIcon
                          className={cn(
                            "mt-0.5 size-3.5 shrink-0 transition-transform",
                            open && "rotate-90",
                          )}
                          aria-hidden="true"
                        />
                        {row.name}
                      </button>
                    ) : (
                      <span className="font-mono text-[13px] break-all">
                        {row.name}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.presentCount} / {loadedCount}
                  </TableCell>
                </TableRow>
                {open && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell
                      colSpan={2}
                      className="pl-9 text-muted-foreground whitespace-normal"
                    >
                      <span className="mb-1 block text-xs">
                        このブランチが無いリポジトリ
                      </span>
                      <ul className="flex flex-col gap-0.5">
                        {row.missing.map((path) => (
                          <li key={path} className="break-all">
                            <RepositoryName path={path} />
                          </li>
                        ))}
                      </ul>
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
