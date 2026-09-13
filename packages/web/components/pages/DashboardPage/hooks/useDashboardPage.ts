"use client"

import {
  type BulkReport,
  ConnectionError,
  createPlatformAdapter,
  type Namespace,
  type PlatformKind,
  type RepositorySummary,
} from "@git-bulk-maestro/core"
import { useCallback, useEffect, useRef, useState } from "react"
import { useConnection } from "../../../../features/connection"
import { useNamespace } from "../../../../features/namespace"

/** リポジトリ一覧の取得状態。接続と Namespace が揃っている前提で持つ内部状態。 */
type RepositoryListState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; report: BulkReport<RepositorySummary> }

/**
 * `DashboardPage` の表示状態。
 *
 * 接続未設定・Namespace 未選択・取得中・取得失敗・一覧が空・表示可能の6状態を
 * 1つの判別共用体にまとめ、見た目側(`PresentationalDashboardPage`)は分岐を
 * 追加せずに描くだけにする。
 */
export type DashboardPageState =
  | { status: "connection-required" }
  | { status: "namespace-required" }
  | { status: "loading"; kind: PlatformKind; namespace: Namespace }
  | {
      status: "error"
      kind: PlatformKind
      namespace: Namespace
      message: string
      onRetry: () => void
    }
  | {
      status: "empty"
      kind: PlatformKind
      namespace: Namespace
      onResync: () => void
    }
  | {
      status: "ready"
      kind: PlatformKind
      namespace: Namespace
      report: BulkReport<RepositorySummary>
      onResync: () => void
    }

export function useDashboardPage(): DashboardPageState {
  const { connection } = useConnection()
  const { selected } = useNamespace()

  const [list, setList] = useState<RepositoryListState>({ status: "loading" })
  // 進行中の取得だけを反映するための通し番号(再同期や対象変更で古い応答を無視する)。
  const requestIdRef = useRef(0)

  const fetchRepositories = useCallback(
    (kind: PlatformKind, host: string, token: string, namespace: Namespace) => {
      const requestId = requestIdRef.current + 1
      requestIdRef.current = requestId
      setList({ status: "loading" })

      const adapter = createPlatformAdapter({
        endpoint: { kind, baseUrl: host },
        token,
      })

      adapter
        .listRepositories(namespace)
        .then((report) => {
          if (requestIdRef.current !== requestId) return
          setList({ status: "ready", report })
        })
        .catch((error: unknown) => {
          if (requestIdRef.current !== requestId) return
          const message =
            error instanceof ConnectionError ? error.message : String(error)
          setList({ status: "error", message })
        })
    },
    [],
  )

  useEffect(() => {
    if (connection === undefined || selected === undefined) {
      // 進行中の取得があれば、その応答が届いても無視させる
      requestIdRef.current += 1
      return
    }
    fetchRepositories(
      connection.kind,
      connection.host,
      connection.token,
      selected,
    )
  }, [connection, selected, fetchRepositories])

  if (connection === undefined) return { status: "connection-required" }
  if (selected === undefined) return { status: "namespace-required" }

  const reload = () => {
    fetchRepositories(
      connection.kind,
      connection.host,
      connection.token,
      selected,
    )
  }

  switch (list.status) {
    case "loading":
      return { status: "loading", kind: connection.kind, namespace: selected }
    case "error":
      return {
        status: "error",
        kind: connection.kind,
        namespace: selected,
        message: list.message,
        onRetry: reload,
      }
    case "ready":
      if (list.report.outcomes.length === 0) {
        return {
          status: "empty",
          kind: connection.kind,
          namespace: selected,
          onResync: reload,
        }
      }
      return {
        status: "ready",
        kind: connection.kind,
        namespace: selected,
        report: list.report,
        onResync: reload,
      }
  }
}
