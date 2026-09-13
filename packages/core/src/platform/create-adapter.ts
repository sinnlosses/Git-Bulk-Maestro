import { verifyGithubConnection } from "../github/connection"
import { listGithubNamespaces } from "../github/namespaces"
import { listGithubRepositories } from "../github/repositories"
import { verifyGitlabConnection } from "../gitlab/connection"
import { listGitlabNamespaces } from "../gitlab/namespaces"
import { listGitlabRepositories } from "../gitlab/repositories"
import type { Connection, PlatformAdapter } from "./adapter"

/**
 * 接続からプラットフォームごとの実装を選び、関数テーブルとして組み立てる。呼び出し側は
 * これだけを使い、`connection.endpoint.kind` を自分で見ない。
 *
 * 戻り値は今実装があるメソッドだけに絞ってある。後続タスクで `listTags` などの実装が
 * 増えたら、この `Pick` に並びを足していく(未実装のメソッドにスタブは置かない)。
 */
export function createPlatformAdapter(
  connection: Connection,
): Pick<
  PlatformAdapter,
  "verifyConnection" | "listNamespaces" | "listRepositories"
> {
  // `default` を置かないのは、プラットフォームを増やしたときに型エラーで気づけるように
  // するため(`platform/labels.ts` と同じ形)。
  switch (connection.endpoint.kind) {
    case "github":
      return {
        verifyConnection: () => verifyGithubConnection(connection),
        listNamespaces: () => listGithubNamespaces(connection),
        listRepositories: (namespace) =>
          listGithubRepositories(connection, namespace),
      }
    case "gitlab":
      return {
        verifyConnection: () => verifyGitlabConnection(connection),
        listNamespaces: () => listGitlabNamespaces(connection),
        listRepositories: (namespace) =>
          listGitlabRepositories(connection, namespace),
      }
  }
}
