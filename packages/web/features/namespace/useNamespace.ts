"use client"

import { ConnectionError, type Namespace } from "@git-bulk-maestro/core"
import { useQuery } from "@tanstack/react-query"
import { useConnection } from "../connection"
import { namespaceListQuery } from "./namespaceListQuery"
import { useNamespaceSelection } from "./useNamespaceSelection"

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

interface NamespaceValue {
  list: NamespaceListState
  /** 選択中の Namespace。一覧が届いていない、または選択が一覧に無い場合は undefined。 */
  selected: Namespace | undefined
  selectNamespace: (namespace: Namespace) => void
  /** 取得に失敗したときの再試行。 */
  reload: () => void
}

export function useNamespace(): NamespaceValue {
  const { connection } = useConnection()
  const selectedPath = useNamespaceSelection((s) => s.selectedPath)
  const selectNamespace = useNamespaceSelection((s) => s.selectNamespace)
  const query = useQuery(namespaceListQuery(connection))

  let list: NamespaceListState
  if (connection === undefined) {
    list = { status: "connection-required" }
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
  } else {
    list = { status: "ready", namespaces: query.data }
  }

  const selected =
    list.status === "ready"
      ? list.namespaces.find((namespace) => namespace.path === selectedPath)
      : undefined

  const reload = () => {
    if (connection === undefined) return
    void query.refetch()
  }

  return { list, selected, selectNamespace, reload }
}
