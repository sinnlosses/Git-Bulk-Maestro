import { createPlatformAdapter } from "@git-bulk-maestro/core"
import { queryOptions, skipToken } from "@tanstack/react-query"
import type { StoredConnection } from "../connection"

/**
 * Namespace 一覧の問い合わせ。取得は接続が変わったときと再試行のときだけで、画面の
 * 移動では取り直さない。
 */
export function namespaceListQuery(connection: StoredConnection | undefined) {
  return queryOptions({
    queryKey: ["namespaces", connection],
    queryFn:
      connection === undefined
        ? skipToken
        : () =>
            createPlatformAdapter({
              endpoint: { kind: connection.kind, baseUrl: connection.host },
              token: connection.token,
            }).listNamespaces(),
    staleTime: Infinity,
    gcTime: 30 * 60 * 1000,
    retryOnMount: false,
  })
}
