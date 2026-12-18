"use client"

import type {
  BulkReport,
  Namespace,
  PlatformKind,
  RepositorySummary,
} from "@git-conductor/core"
import { useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { BRANCH_LIST_KEY } from "../../../../features/branchList"
import { useConnection } from "../../../../features/connection"
import { useNamespace } from "../../../../features/namespace"
import {
  REPOSITORY_EXTRAS_KEY,
  type RowExtras,
  useRepositoryExtras,
} from "../../../../features/repositoryExtras"
import {
  useMarkKnownOnLeave,
  useRepositorySelection,
} from "../../../../features/repositorySelection"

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
      /** 最新タグと直近の CI。キーは `repositoryPath()`。一覧の取得に失敗した行は持たない。 */
      extras: ReadonlyMap<string, RowExtras>
      onResync: () => void
      selection: DashboardSelection
    }

/** ダッシュボードの選択の列と切り替え。 */
export interface DashboardSelection {
  selectedPaths: ReadonlySet<string>
  /** 前回の選択以降に増えて、まだ確認していないリポジトリ。 */
  newPaths: ReadonlySet<string>
  onlySelected: boolean
  onChangeOnlySelected: (only: boolean) => void
  onToggle: (path: string) => void
  onSelectAll: () => void
  onDeselectAll: () => void
}

export function useDashboardPage(): DashboardPageState {
  const { connection } = useConnection()
  const { selected } = useNamespace()
  const selection = useRepositorySelection()
  const { list, reload } = selection
  const [onlySelected, setOnlySelected] = useState(false)
  const extras = useRepositoryExtras(list)
  const queryClient = useQueryClient()
  useMarkKnownOnLeave(list.status === "ready")

  const resync = () => {
    reload()
    void queryClient.invalidateQueries({ queryKey: [REPOSITORY_EXTRAS_KEY] })
    void queryClient.invalidateQueries({ queryKey: [BRANCH_LIST_KEY] })
  }

  if (connection === undefined) return { status: "connection-required" }
  if (selected === undefined) return { status: "namespace-required" }

  const base = { kind: connection.kind, namespace: selected }

  switch (list.status) {
    case "connection-required":
    case "namespace-required":
    case "loading":
      return { status: "loading", ...base }
    case "error":
      return {
        status: "error",
        ...base,
        message: list.message,
        onRetry: reload,
      }
    case "ready":
      if (list.report.outcomes.length === 0) {
        return { status: "empty", ...base, onResync: reload }
      }
      return {
        status: "ready",
        ...base,
        report: list.report,
        extras,
        onResync: resync,
        selection: {
          selectedPaths: new Set(selection.selectedPaths),
          newPaths: new Set(selection.newPaths),
          onlySelected,
          onChangeOnlySelected: setOnlySelected,
          onToggle: selection.toggle,
          onSelectAll: () => selection.select(selection.paths),
          onDeselectAll: () => selection.deselect(selection.paths),
        },
      }
  }
}
