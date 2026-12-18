import {
  createPlatformAdapter,
  type Namespace,
  repositoryPath,
} from "@git-conductor/core"
import { queryOptions, skipToken } from "@tanstack/react-query"
import type { StoredConnection } from "../connection"
import { selectionStorageKey } from "./selection"
import { useRepositorySelectionStore } from "./useRepositorySelectionStore"

/** ある接続のリポジトリ一覧の問い合わせすべてに当たるキーの前半。 */
export function repositoryListKeyPrefix(
  connection: StoredConnection | undefined,
) {
  return ["repositories", connection] as const
}

/**
 * リポジトリ一覧の問い合わせ。取得は接続か Namespace が変わったときと再同期・再試行の
 * ときだけで、画面の移動では取り直さない。
 *
 * 一覧が届いたら、返す前に保存した選択をその一覧に合わせる。取得の完了が選択を合わせる
 * 唯一の契機なので、一覧と選択は同じ描画でそろう。
 */
export function repositoryListQuery(
  connection: StoredConnection | undefined,
  namespace: Namespace | undefined,
) {
  return queryOptions({
    queryKey: [...repositoryListKeyPrefix(connection), namespace?.path],
    queryFn:
      connection === undefined || namespace === undefined
        ? skipToken
        : async () => {
            const report = await createPlatformAdapter({
              endpoint: { kind: connection.kind, baseUrl: connection.host },
              token: connection.token,
            }).listRepositories(namespace)
            useRepositorySelectionStore.getState().resolve(
              selectionStorageKey(
                connection.kind,
                connection.host,
                namespace.path,
              ),
              report.outcomes.map((outcome) =>
                repositoryPath(outcome.repository),
              ),
            )
            return report
          },
    staleTime: Infinity,
    gcTime: 30 * 60 * 1000,
    retryOnMount: false,
  })
}
