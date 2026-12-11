"use client"

import {
  type Namespace,
  namespaceLabel,
  repositoryPath,
} from "@git-bulk-maestro/core"
import { useState } from "react"
import { useConnection } from "../../../../../../features/connection"
import { useNamespace } from "../../../../../../features/namespace"
import {
  filterByName,
  readSelectionSummary,
  useRepositorySelection,
} from "../../../../../../features/repositorySelection"

export interface PanelNamespace {
  path: string
  label: string
  /** 前回の選択の件数。記憶が無ければ、開くとすべて選択になる旨。 */
  note: string
  current: boolean
}

export interface PanelRepository {
  path: string
  name: string
  /** 取得に失敗した行では `undefined`。 */
  defaultBranch: string | undefined
  selected: boolean
  isNew: boolean
}

export type PanelRepositories =
  | { status: "loading" }
  | { status: "error"; message: string; onRetry: () => void }
  | {
      status: "ready"
      /** 名前の絞り込みを通った行。 */
      rows: PanelRepository[]
      total: number
      selectedCount: number
      onToggle: (path: string) => void
      onSelectVisible: () => void
      onDeselectVisible: () => void
    }

/**
 * ヘッダーの対象のピルとパネルの表示状態。Namespace の一覧が無い間の4状態と、
 * 選べる状態(`ready`)を1つの判別共用体にまとめる。
 */
export type RepositorySelectionPanelState =
  | { status: "connection-required" }
  | { status: "loading"; label: string }
  | { status: "error"; label: string; message: string; onRetry: () => void }
  | { status: "empty"; label: string }
  | {
      status: "ready"
      label: string
      namespace: Namespace | undefined
      namespaces: PanelNamespace[]
      repositories: PanelRepositories
      /** ピルに出す件数。Namespace が未選択のときは `undefined`。 */
      counts: { selected: number; total: number; added: number } | undefined
      open: boolean
      onOpenChange: (open: boolean) => void
      view: "repositories" | "namespaces"
      onChangeView: (view: "repositories" | "namespaces") => void
      repositoryQuery: string
      onChangeRepositoryQuery: (query: string) => void
      namespaceQuery: string
      onChangeNamespaceQuery: (query: string) => void
      onSelectNamespace: (path: string) => void
    }

function namespaceNote(kind: string, host: string, path: string): string {
  const summary = readSelectionSummary(kind, host, path)
  if (summary === undefined) return "未選択(開くとすべて選択)"
  return `前回 ${summary.total} 件中 ${summary.selected} 件を選択`
}

export function useRepositorySelectionPanel(): RepositorySelectionPanelState {
  const { connection } = useConnection()
  const {
    list: namespaceList,
    selected: namespace,
    selectNamespace,
    reload: reloadNamespaces,
  } = useNamespace()
  const selection = useRepositorySelection()

  const { panelOpen: open, setPanelOpen: setOpen } = selection
  const [view, setView] = useState<"repositories" | "namespaces">(
    "repositories",
  )
  const [repositoryQuery, setRepositoryQuery] = useState("")
  const [namespaceQuery, setNamespaceQuery] = useState("")

  if (
    connection === undefined ||
    namespaceList.status === "connection-required"
  ) {
    return { status: "connection-required" }
  }

  const label = namespaceLabel(connection.kind)

  switch (namespaceList.status) {
    case "loading":
      return { status: "loading", label }
    case "error":
      return {
        status: "error",
        label,
        message: namespaceList.message,
        onRetry: reloadNamespaces,
      }
    case "ready":
      break
  }
  if (namespaceList.namespaces.length === 0) return { status: "empty", label }

  const { list, selectedPaths, newPaths, markKnown } = selection

  const onOpenChange = (next: boolean) => {
    setOpen(next)
    if (next) return
    markKnown()
    setView("repositories")
    setRepositoryQuery("")
    setNamespaceQuery("")
  }

  const namespaceRows = namespaceQuery.trim().toLowerCase()
  const namespaces: PanelNamespace[] = namespaceList.namespaces
    .filter(
      (item) =>
        namespaceRows === "" ||
        item.label.toLowerCase().includes(namespaceRows) ||
        item.path.toLowerCase().includes(namespaceRows),
    )
    .map((item) => ({
      path: item.path,
      label: item.label,
      note: namespaceNote(connection.kind, connection.host, item.path),
      current: item.path === namespace?.path,
    }))

  const repositories = ((): PanelRepositories => {
    switch (list.status) {
      case "ready": {
        const selectedSet = new Set(selectedPaths)
        const newSet = new Set(newPaths)
        const all: PanelRepository[] = list.report.outcomes.map((outcome) => {
          const path = repositoryPath(outcome.repository)
          return {
            path,
            name: outcome.repository.name,
            defaultBranch:
              outcome.status === "fulfilled"
                ? outcome.value.defaultBranch
                : undefined,
            selected: selectedSet.has(path),
            isNew: newSet.has(path),
          }
        })
        const visiblePaths = new Set(
          filterByName(
            all.map((row) => row.path),
            repositoryQuery,
          ),
        )
        const rows = all.filter((row) => visiblePaths.has(row.path))
        return {
          status: "ready",
          rows,
          total: all.length,
          selectedCount: selectedPaths.length,
          onToggle: selection.toggle,
          onSelectVisible: () => selection.select(rows.map((row) => row.path)),
          onDeselectVisible: () =>
            selection.deselect(rows.map((row) => row.path)),
        }
      }
      case "error":
        return {
          status: "error",
          message: list.message,
          onRetry: selection.reload,
        }
      default:
        return { status: "loading" }
    }
  })()

  return {
    status: "ready",
    label,
    namespace,
    namespaces,
    repositories,
    counts:
      list.status === "ready"
        ? {
            selected: selectedPaths.length,
            total: selection.paths.length,
            added: newPaths.length,
          }
        : undefined,
    open,
    onOpenChange,
    view,
    onChangeView: setView,
    repositoryQuery,
    onChangeRepositoryQuery: setRepositoryQuery,
    namespaceQuery,
    onChangeNamespaceQuery: setNamespaceQuery,
    onSelectNamespace: (path) => {
      const next = namespaceList.namespaces.find((item) => item.path === path)
      if (next !== undefined) selectNamespace(next)
      setView("repositories")
      setNamespaceQuery("")
      setRepositoryQuery("")
    },
  }
}
