"use client"

import { create } from "zustand"
import { readJson, removeKey, writeJson } from "../../lib/storage"
import {
  CONNECTION_STORAGE_KEY,
  type StoredConnection,
  storedConnectionSchema,
} from "./types"

interface ConnectionState {
  connection: StoredConnection | undefined
  hydrate: () => void
  saveConnection: (connection: StoredConnection) => void
  clearConnection: () => void
}

// 初期値はサーバーと同じ「未設定」にしておき、マウント後に `hydrate` で実際の値へ合わせる
// (`features/theme` の store と同じくハイドレーション不一致を避けるため)。
export const useConnection = create<ConnectionState>()((set) => ({
  connection: undefined,
  hydrate: () =>
    set({
      connection: readJson(CONNECTION_STORAGE_KEY, storedConnectionSchema),
    }),
  saveConnection: (next) => {
    writeJson(CONNECTION_STORAGE_KEY, next)
    set({ connection: next })
  },
  clearConnection: () => {
    removeKey(CONNECTION_STORAGE_KEY)
    set({ connection: undefined })
  },
}))
