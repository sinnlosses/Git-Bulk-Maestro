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
import { type StoredConnection, useConnection } from "../connection"
import { NAMESPACE_STORAGE_KEY, type StoredNamespaceSelection } from "./types"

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

// 保存値が壊れている(JSON でない・path が無い)場合は「未選択」として扱う。
function parseStoredSelection(
  raw: string,
): StoredNamespaceSelection | undefined {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return undefined
  }

  if (!isRecord(parsed)) return undefined

  const { path } = parsed
  if (typeof path !== "string" || path.length === 0) return undefined

  return { path }
}

function readStoredSelection(): StoredNamespaceSelection | undefined {
  try {
    const raw = localStorage.getItem(NAMESPACE_STORAGE_KEY)
    return raw === null ? undefined : parseStoredSelection(raw)
  } catch {
    // プライベートウィンドウやサイトデータのブロックで localStorage に触れないことがある。
    // その場合も画面を壊さず「未選択」として扱う。
    return undefined
  }
}

function writeStoredSelection(selection: StoredNamespaceSelection): void {
  try {
    localStorage.setItem(NAMESPACE_STORAGE_KEY, JSON.stringify(selection))
  } catch {
    // 保存に失敗しても、このセッション中はメモリ上の値をそのまま使う
  }
}

function clearStoredSelection(): void {
  try {
    localStorage.removeItem(NAMESPACE_STORAGE_KEY)
  } catch {
    // 失敗しても致命的ではない(次回起動時に古い値が残るだけ)
  }
}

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
    setSelectedPath(readStoredSelection()?.path)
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
      clearStoredSelection()
    }
  }, [list, selectedPath])

  const selectNamespace = useCallback((namespace: Namespace) => {
    setSelectedPath(namespace.path)
    writeStoredSelection({ path: namespace.path })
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
