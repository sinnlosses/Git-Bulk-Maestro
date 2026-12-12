"use client"

import { useQuery } from "@tanstack/react-query"
import { useEffect } from "react"
import { queryClient } from "../../lib/queryClient"
import { useConnection } from "../connection"
import { namespaceListQuery } from "./namespaceListQuery"
import { useNamespaceSelection } from "./useNamespaceSelection"

/**
 * 一覧の取得が成功するたびに、保存した選択が一覧に残っているかを確かめる。保存値を消すのは
 * ここだけ。`QueryClientProvider` の外(`AppProviders` の本体)で呼ぶので、`queryClient` を渡す。
 */
export function useDropUnlistedNamespace() {
  const { connection } = useConnection()
  const { data } = useQuery(namespaceListQuery(connection), queryClient)

  useEffect(() => {
    if (data !== undefined) useNamespaceSelection.getState().dropUnlisted(data)
  }, [data])
}
