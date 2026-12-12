"use client"

import {
  ConnectionError,
  createPlatformAdapter,
  type Namespace,
} from "@git-bulk-maestro/core"
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"
import { readJson, removeKey, writeJson } from "../../lib/storage"
import { type StoredConnection, useConnection } from "../connection"
import { NAMESPACE_STORAGE_KEY, storedNamespaceSelectionSchema } from "./types"

/**
 * Namespace 一覧の取得状態。
 *
 * 接続が無ければ一覧を取りに行かない(`connection-required`)。それ以外は取得中・失敗・
 * 成功の3状態。
 */
export type NamespaceListState =
  | { status: "connection-required" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; namespaces: Namespace[] }

interface NamespaceContextValue {
  list: NamespaceListState
  /** 選択中の Namespace。一覧が届いていない、または選択が一覧に無い場合は undefined。 */
  selected: Namespace | undefined
  selectNamespace: (namespace: Namespace) => void
  /** 取得に失敗したときの再試行。 */
  reload: () => void
}

const NamespaceContext = createContext<NamespaceContextValue | undefined>(
  undefined,
)

export function NamespaceProvider({ children }: { children: ReactNode }) {
  const { connection } = useConnection()

  const [list, setList] = useState<NamespaceListState>({
    status: "connection-required",
  })
  // 初期値はサーバーと同じ「未選択」にしておき、マウント後に保存値へ合わせる
  // (`features/connection` の ConnectionProvider と同じくハイドレーション不一致を避けるため)。
  const [selectedPath, setSelectedPath] = useState<string | undefined>(
    undefined,
  )
  // 進行中の取得だけを反映するための通し番号(再試行や接続変更で古い応答を無視する)。
  const requestIdRef = useRef(0)

  useEffect(() => {
    setSelectedPath(
      readJson(NAMESPACE_STORAGE_KEY, storedNamespaceSelectionSchema)?.path,
    )
  }, [])

  const fetchNamespaces = useCallback((target: StoredConnection) => {
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    setList({ status: "loading" })

    const adapter = createPlatformAdapter({
      endpoint: { kind: target.kind, baseUrl: target.host },
      token: target.token,
    })

    adapter
      .listNamespaces()
      .then((namespaces) => {
        if (requestIdRef.current !== requestId) return
        setList({ status: "ready", namespaces })
      })
      .catch((error: unknown) => {
        if (requestIdRef.current !== requestId) return
        const message =
          error instanceof ConnectionError ? error.message : String(error)
        setList({ status: "error", message })
      })
  }, [])

  useEffect(() => {
    if (connection === undefined) {
      // 進行中の取得があれば、その応答が届いても無視させる
      requestIdRef.current += 1
      setList({ status: "connection-required" })
      return
    }
    fetchNamespaces(connection)
  }, [connection, fetchNamespaces])

  // 一覧が届いたら、保存されている選択がその中にあるか確かめる。無ければ(消えた・
  // 接続先が変わった)未選択に倒す。
  useEffect(() => {
    if (list.status !== "ready" || selectedPath === undefined) return
    const stillExists = list.namespaces.some(
      (namespace) => namespace.path === selectedPath,
    )
    if (!stillExists) {
      setSelectedPath(undefined)
      removeKey(NAMESPACE_STORAGE_KEY)
    }
  }, [list, selectedPath])

  const selectNamespace = useCallback((namespace: Namespace) => {
    setSelectedPath(namespace.path)
    writeJson(NAMESPACE_STORAGE_KEY, { path: namespace.path })
  }, [])

  const reload = useCallback(() => {
    if (connection === undefined) return
    fetchNamespaces(connection)
  }, [connection, fetchNamespaces])

  const selected: Namespace | undefined =
    list.status === "ready"
      ? list.namespaces.find((namespace) => namespace.path === selectedPath)
      : undefined

  return (
    <NamespaceContext.Provider
      value={{ list, selected, selectNamespace, reload }}
    >
      {children}
    </NamespaceContext.Provider>
  )
}

export function useNamespace(): NamespaceContextValue {
  const value = useContext(NamespaceContext)
  if (value === undefined) {
    throw new Error("useNamespace は NamespaceProvider の内側で呼ぶこと")
  }
  return value
}
