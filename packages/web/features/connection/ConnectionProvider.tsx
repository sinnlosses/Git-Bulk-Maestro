"use client"

import { isPlatformKind, type PlatformKind } from "@git-bulk-maestro/core"
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react"
import { CONNECTION_STORAGE_KEY, type StoredConnection } from "./types"

interface ConnectionContextValue {
  connection: StoredConnection | undefined
  saveConnection: (connection: StoredConnection) => void
  clearConnection: () => void
}

const ConnectionContext = createContext<ConnectionContextValue | undefined>(
  undefined,
)

function isStoredPlatformKind(value: unknown): value is PlatformKind {
  return typeof value === "string" && isPlatformKind(value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

// 保存値が壊れている(JSON でない・フィールドが足りない・種別が "github"/"gitlab" 以外)
// 場合は「未設定」として扱う。中途半端な値をそのまま接続に使ってしまうのを防ぐ。
function parseStoredConnection(raw: string): StoredConnection | undefined {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return undefined
  }

  if (!isRecord(parsed)) return undefined

  const { kind, host, token } = parsed
  if (!isStoredPlatformKind(kind)) return undefined
  if (typeof host !== "string" || host.length === 0) return undefined
  if (typeof token !== "string" || token.length === 0) return undefined

  return { kind, host, token }
}

function readStoredConnection(): StoredConnection | undefined {
  try {
    const raw = localStorage.getItem(CONNECTION_STORAGE_KEY)
    return raw === null ? undefined : parseStoredConnection(raw)
  } catch {
    // プライベートウィンドウやサイトデータのブロックで localStorage に触れないことがある。
    // その場合も画面を壊さず「未設定」として扱う。
    return undefined
  }
}

export function ConnectionProvider({ children }: { children: ReactNode }) {
  // 初期値はサーバーと同じ「未設定」にしておき、マウント後に実際の値へ合わせる
  // (`features/theme` の ThemeProvider と同じくハイドレーション不一致を避けるため)。
  const [connection, setConnection] = useState<StoredConnection | undefined>(
    undefined,
  )

  useEffect(() => {
    setConnection(readStoredConnection())
  }, [])

  const saveConnection = useCallback((next: StoredConnection) => {
    setConnection(next)
    try {
      localStorage.setItem(CONNECTION_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // 保存に失敗しても、このセッション中はメモリ上の値をそのまま使う
    }
  }, [])

  const clearConnection = useCallback(() => {
    setConnection(undefined)
    try {
      localStorage.removeItem(CONNECTION_STORAGE_KEY)
    } catch {
      // 失敗しても致命的ではない(次回起動時に古い値が残るだけ)
    }
  }, [])

  return (
    <ConnectionContext.Provider
      value={{ connection, saveConnection, clearConnection }}
    >
      {children}
    </ConnectionContext.Provider>
  )
}

export function useConnection(): ConnectionContextValue {
  const value = useContext(ConnectionContext)
  if (value === undefined) {
    throw new Error("useConnection は ConnectionProvider の内側で呼ぶこと")
  }
  return value
}
