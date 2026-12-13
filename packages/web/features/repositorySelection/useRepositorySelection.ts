"use client"

import {
  type BulkReport,
  ConnectionError,
  type RepositorySummary,
  repositoryPath,
} from "@git-bulk-maestro/core"
import { useQuery } from "@tanstack/react-query"
import { useConnection } from "../connection"
import { useNamespace } from "../namespace"
import { repositoryListQuery } from "./repositoryListQuery"
import {
  newRepositories,
  type RepositorySelection,
  selectionStorageKey,
} from "./selection"
import { useRepositorySelectionStore } from "./useRepositorySelectionStore"

/**
 * 選択中の Namespace のリポジトリ一覧の取得状態。
 *
 * 接続と Namespace が決まっていなければ取りに行かない。`ready` は一覧と、それに合わせた
 * 選択(保存先のキーを添える)を同時に持つ。`dataUpdatedAt` は一覧を取り直すたびに変わる。
 */
export type RepositoryListState =
  | { status: "connection-required" }
  | { status: "namespace-required" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready"
      report: BulkReport<RepositorySummary>
      dataUpdatedAt: number
      storageKey: string
      selection: RepositorySelection
    }

interface RepositorySelectionValue {
  list: RepositoryListState
  /** 一覧を取得し直す(再同期・再試行)。 */
  reload: () => void
  /** 一覧のリポジトリのパス(`namespace/name`)。`ready` でなければ空。 */
  paths: readonly string[]
  /** 選択しているリポジトリのパス。`ready` でなければ空。 */
  selectedPaths: readonly string[]
  /** 前回の選択以降に増えて、まだ確認していないリポジトリのパス。 */
  newPaths: readonly string[]
  toggle: (path: string) => void
  select: (paths: readonly string[]) => void
  deselect: (paths: readonly string[]) => void
  /** パネルを閉じるとき。いまある新規のリポジトリを既知にする。 */
  markKnown: () => void
  panelOpen: boolean
  setPanelOpen: (open: boolean) => void
  panelView: "repositories" | "namespaces"
  setPanelView: (view: "repositories" | "namespaces") => void
}

const NO_PATHS: readonly string[] = []

export function useRepositorySelection(): RepositorySelectionValue {
  const { connection } = useConnection()
  const { selected: namespace } = useNamespace()
  const query = useQuery(repositoryListQuery(connection, namespace))
  const store = useRepositorySelectionStore()

  const storageKey =
    connection === undefined || namespace === undefined
      ? undefined
      : selectionStorageKey(connection.kind, connection.host, namespace.path)
  const selection =
    storageKey === undefined ? undefined : store.selections[storageKey]

  let list: RepositoryListState
  if (connection === undefined) {
    list = { status: "connection-required" }
  } else if (namespace === undefined) {
    list = { status: "namespace-required" }
  } else if (query.status === "pending" || query.isFetching) {
    list = { status: "loading" }
  } else if (query.status === "error") {
    list = {
      status: "error",
      message:
        query.error instanceof ConnectionError
          ? query.error.message
          : String(query.error),
    }
  } else if (storageKey === undefined || selection === undefined) {
    list = { status: "loading" }
  } else {
    list = {
      status: "ready",
      report: query.data,
      dataUpdatedAt: query.dataUpdatedAt,
      storageKey,
      selection,
    }
  }

  const paths =
    list.status === "ready"
      ? list.report.outcomes.map((outcome) =>
          repositoryPath(outcome.repository),
        )
      : NO_PATHS

  const reload = () => {
    if (connection === undefined || namespace === undefined) return
    void query.refetch()
  }

  return {
    list,
    reload,
    paths,
    selectedPaths: list.status === "ready" ? list.selection.selected : NO_PATHS,
    newPaths:
      list.status === "ready"
        ? newRepositories(list.selection, paths)
        : NO_PATHS,
    toggle: (path) => {
      if (storageKey !== undefined) store.toggle(storageKey, path)
    },
    select: (selected) => {
      if (storageKey !== undefined) store.select(storageKey, selected)
    },
    deselect: (deselected) => {
      if (storageKey !== undefined) store.deselect(storageKey, deselected)
    },
    markKnown: () => {
      if (storageKey !== undefined) store.markKnown(storageKey, paths)
    },
    panelOpen: store.panelOpen,
    setPanelOpen: store.setPanelOpen,
    panelView: store.panelView,
    setPanelView: store.setPanelView,
  }
}
