"use client"

import {
  createPlatformAdapter,
  loadAllRepositoryExtras,
  repositoryPath,
} from "@git-bulk-maestro/core"
import { useEffect, useRef, useState } from "react"
import { useConnection } from "../connection"
import type { RepositoryListState } from "../repositorySelection"
import {
  discardExtras,
  type ExtrasMachine,
  initialExtras,
  type RowExtras,
  settleExtras,
  startExtras,
} from "./extrasState"

const NO_ROWS: ReadonlyMap<string, RowExtras> = new Map()

/**
 * 一覧の各行の最新タグと直近の CI を、一覧の表示のあとにリポジトリごとの追加のリクエストで
 * 取得する。届いた行から反映し、一覧の取得に失敗した行は対象にしない。
 *
 * キーは `repositoryPath()`。接続・Namespace が変わったか、一覧を取り直したら、出ている結果を
 * 捨てて取り直す。
 */
export function useRepositoryExtras(
  list: RepositoryListState,
): ReadonlyMap<string, RowExtras> {
  const { connection } = useConnection()
  const machineRef = useRef<ExtrasMachine>(initialExtras())
  const [rows, setRows] = useState<ReadonlyMap<string, RowExtras>>(NO_ROWS)

  const report = list.status === "ready" ? list.report : undefined
  const dataUpdatedAt = list.status === "ready" ? list.dataUpdatedAt : undefined

  useEffect(() => {
    const apply = (next: ExtrasMachine) => {
      machineRef.current = next
      setRows(next.rows)
    }
    apply(discardExtras(machineRef.current))
    if (
      connection === undefined ||
      report === undefined ||
      dataUpdatedAt === undefined
    ) {
      return
    }

    const summaries = report.outcomes.flatMap((outcome) =>
      outcome.status === "fulfilled" ? [outcome.value] : [],
    )
    if (summaries.length === 0) return

    const started = startExtras(
      machineRef.current,
      summaries.map((summary) => repositoryPath(summary.repository)),
    )
    apply(started)
    const { requestId } = started

    const adapter = createPlatformAdapter({
      endpoint: { kind: connection.kind, baseUrl: connection.host },
      token: connection.token,
    })

    loadAllRepositoryExtras(adapter, summaries, (summary, extras) => {
      apply(
        settleExtras(
          machineRef.current,
          requestId,
          repositoryPath(summary.repository),
          extras,
        ),
      )
    })
  }, [connection, report, dataUpdatedAt])

  return rows
}
