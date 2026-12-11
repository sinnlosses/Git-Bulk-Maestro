"use client"

import {
  type BulkReport,
  ConnectionError,
  createPlatformAdapter,
  type RepositorySummary,
  repositoryPath,
} from "@git-bulk-maestro/core"
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { useConnection } from "../connection"
import { useNamespace } from "../namespace"
import {
  deselectRepositories,
  markAllKnown,
  newRepositories,
  type RepositorySelection,
  resolveSelection,
  selectionStorageKey,
  selectRepositories,
  toggleRepository,
} from "./selection"
import { readStoredSelection, writeStoredSelection } from "./selectionStorage"

/**
 * 選択中の Namespace のリポジトリ一覧の取得状態。
 *
 * 接続と Namespace が決まっていなければ取りに行かない。`ready` は一覧と、それに合わせた
 * 選択(保存先のキーを添える)を同時に持つ。
 */
export type RepositoryListState =
  | { status: "connection-required" }
  | { status: "namespace-required" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready"
      report: BulkReport<RepositorySummary>
      storageKey: string
      selection: RepositorySelection
    }

interface RepositorySelectionContextValue {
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
  /** ヘッダーの選択のパネルが開いているか。プレビューの「対象の選択を変更」から開けるよう、ここで持つ。 */
  panelOpen: boolean
  setPanelOpen: (open: boolean) => void
}

const RepositorySelectionContext = createContext<
  RepositorySelectionContextValue | undefined
>(undefined)

const NO_PATHS: readonly string[] = []

export function RepositorySelectionProvider({
  children,
}: {
  children: ReactNode
}) {
  const { connection } = useConnection()
  const { selected: namespace } = useNamespace()

  const [panelOpen, setPanelOpen] = useState(false)
  const [list, setList] = useState<RepositoryListState>({
    status: "connection-required",
  })
  // 進行中の取得だけを反映するための通し番号(再同期や対象変更で古い応答を無視する)。
  const requestIdRef = useRef(0)

  const fetchRepositories = useCallback(() => {
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId

    if (connection === undefined) {
      setList({ status: "connection-required" })
      return
    }
    if (namespace === undefined) {
      setList({ status: "namespace-required" })
      return
    }
    setList({ status: "loading" })

    const adapter = createPlatformAdapter({
      endpoint: { kind: connection.kind, baseUrl: connection.host },
      token: connection.token,
    })
    const storageKey = selectionStorageKey(
      connection.kind,
      connection.host,
      namespace.path,
    )

    adapter
      .listRepositories(namespace)
      .then((report) => {
        if (requestIdRef.current !== requestId) return
        const current = report.outcomes.map((outcome) =>
          repositoryPath(outcome.repository),
        )
        const selection = resolveSelection(
          readStoredSelection(storageKey),
          current,
        )
        writeStoredSelection(storageKey, selection)
        setList({ status: "ready", report, storageKey, selection })
      })
      .catch((error: unknown) => {
        if (requestIdRef.current !== requestId) return
        const message =
          error instanceof ConnectionError ? error.message : String(error)
        setList({ status: "error", message })
      })
  }, [connection, namespace])

  // Namespace 一覧の再取得で `namespace` の参照が変わっても、同じ Namespace なら取り直さない。
  const namespacePath = namespace?.path
  // biome-ignore lint/correctness/useExhaustiveDependencies: 取得の契機は接続と Namespace の path だけ
  useEffect(() => {
    fetchRepositories()
  }, [connection, namespacePath])

  const update = useCallback(
    (change: (selection: RepositorySelection) => RepositorySelection) => {
      setList((previous) => {
        if (previous.status !== "ready") return previous
        const selection = change(previous.selection)
        writeStoredSelection(previous.storageKey, selection)
        return { ...previous, selection }
      })
    },
    [],
  )

  const toggle = useCallback(
    (path: string) => update((selection) => toggleRepository(selection, path)),
    [update],
  )
  const select = useCallback(
    (paths: readonly string[]) =>
      update((selection) => selectRepositories(selection, paths)),
    [update],
  )
  const deselect = useCallback(
    (paths: readonly string[]) =>
      update((selection) => deselectRepositories(selection, paths)),
    [update],
  )

  const paths = useMemo(
    () =>
      list.status === "ready"
        ? list.report.outcomes.map((outcome) =>
            repositoryPath(outcome.repository),
          )
        : NO_PATHS,
    [list],
  )

  const markKnown = useCallback(
    () => update((selection) => markAllKnown(selection, paths)),
    [update, paths],
  )

  const value = useMemo<RepositorySelectionContextValue>(
    () => ({
      list,
      reload: fetchRepositories,
      paths,
      selectedPaths:
        list.status === "ready" ? list.selection.selected : NO_PATHS,
      newPaths:
        list.status === "ready"
          ? newRepositories(list.selection, paths)
          : NO_PATHS,
      toggle,
      select,
      deselect,
      markKnown,
      panelOpen,
      setPanelOpen,
    }),
    [
      list,
      fetchRepositories,
      paths,
      toggle,
      select,
      deselect,
      markKnown,
      panelOpen,
    ],
  )

  return (
    <RepositorySelectionContext.Provider value={value}>
      {children}
    </RepositorySelectionContext.Provider>
  )
}

export function useRepositorySelection(): RepositorySelectionContextValue {
  const value = useContext(RepositorySelectionContext)
  if (value === undefined) {
    throw new Error(
      "useRepositorySelection は RepositorySelectionProvider の内側で呼ぶこと",
    )
  }
  return value
}
