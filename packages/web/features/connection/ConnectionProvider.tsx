"use client"

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react"
import { readJson, removeKey, writeJson } from "../../lib/storage"
import {
  CONNECTION_STORAGE_KEY,
  type StoredConnection,
  storedConnectionSchema,
} from "./types"

interface ConnectionContextValue {
  connection: StoredConnection | undefined
  saveConnection: (connection: StoredConnection) => void
  clearConnection: () => void
}

const ConnectionContext = createContext<ConnectionContextValue | undefined>(
  undefined,
)

export function ConnectionProvider({ children }: { children: ReactNode }) {
  // 初期値はサーバーと同じ「未設定」にしておき、マウント後に実際の値へ合わせる
  // (`features/theme` の ThemeProvider と同じくハイドレーション不一致を避けるため)。
  const [connection, setConnection] = useState<StoredConnection | undefined>(
    undefined,
  )

  useEffect(() => {
    setConnection(readJson(CONNECTION_STORAGE_KEY, storedConnectionSchema))
  }, [])

  const saveConnection = useCallback((next: StoredConnection) => {
    setConnection(next)
    writeJson(CONNECTION_STORAGE_KEY, next)
  }, [])

  const clearConnection = useCallback(() => {
    setConnection(undefined)
    removeKey(CONNECTION_STORAGE_KEY)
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
