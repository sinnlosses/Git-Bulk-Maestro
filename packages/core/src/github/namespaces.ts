import { Octokit } from "@octokit/rest"
import type { Namespace } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { toGithubConnectionError } from "./errors"

/**
 * GitHub の Namespace 一覧を取得する。所属 Organization に加えて、自分のユーザーも
 * `kind: "user"` の Namespace として含める。失敗は `ConnectionError` を投げる。
 */
export async function listGithubNamespaces(
  connection: Connection,
): Promise<Namespace[]> {
  const client = new Octokit({
    auth: connection.token,
    baseUrl: connection.endpoint.baseUrl,
  })

  const [user, organizations] = await Promise.all([
    client.rest.users.getAuthenticated(),
    client.rest.orgs.listForAuthenticatedUser(),
  ]).catch((error) => {
    throw toGithubConnectionError(error)
  })

  // 自分の所有物(ユーザー Namespace)が最初に見えるほうが探しやすいため先頭に置く。
  return [
    {
      kind: "user",
      path: user.data.login,
      // GitHub の表示名は未設定のことがあるため、無ければ login にフォールバックする。
      label: user.data.name ?? user.data.login,
    },
    ...organizations.data.map(
      (organization): Namespace => ({
        kind: "organization",
        path: organization.login,
        // organization-simple には表示名が無く login しか持たないため、それをそのまま使う。
        label: organization.login,
      }),
    ),
  ]
}
