"use client"

import { type Namespace, namespaceLabel } from "@git-bulk-maestro/core"
import { useConnection } from "../../../../../../features/connection"
import { useNamespace } from "../../../../../../features/namespace"

/**
 * `NamespaceSelect` の表示状態。
 *
 * 接続未設定・取得中・取得失敗・一覧が空・選択可能を1つの判別共用体にまとめ、
 * 見た目側(`NamespaceSelect.tsx`)は分岐を追加せずに描くだけにする。
 */
export type NamespaceSelectState =
  | { status: "connection-required" }
  | { status: "loading"; label: string }
  | { status: "error"; label: string; message: string; onRetry: () => void }
  | { status: "empty"; label: string }
  | {
      status: "ready"
      label: string
      namespaces: Namespace[]
      selected: Namespace | undefined
      onSelect: (path: string) => void
    }

export function useNamespaceSelect(): NamespaceSelectState {
  const { connection } = useConnection()
  const { list, selected, selectNamespace, reload } = useNamespace()

  if (connection === undefined || list.status === "connection-required") {
    return { status: "connection-required" }
  }

  // 表示語は接続中のプラットフォームの語(`namespaceLabel`)から引く。種別で
  // 分岐する処理はここに書かない。
  const label = namespaceLabel(connection.kind)

  switch (list.status) {
    case "loading":
      return { status: "loading", label }
    case "error":
      return { status: "error", label, message: list.message, onRetry: reload }
    case "ready":
      if (list.namespaces.length === 0) {
        return { status: "empty", label }
      }
      return {
        status: "ready",
        label,
        namespaces: list.namespaces,
        selected,
        onSelect: (path) => {
          const namespace = list.namespaces.find((item) => item.path === path)
          if (namespace !== undefined) selectNamespace(namespace)
        },
      }
  }
}
