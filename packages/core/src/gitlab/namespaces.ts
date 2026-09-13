import { Gitlab } from "@gitbeaker/rest"
import type { Namespace } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { toGitlabConnectionError } from "./errors"

/**
 * GitLab の Namespace 一覧を取得する。所属グループに加えて、取得できれば自分の個人
 * namespace も `kind: "user"` として含める(GitHub と揃える)。失敗は `ConnectionError` を投げる。
 */
export async function listGitlabNamespaces(
  connection: Connection,
): Promise<Namespace[]> {
  const client = new Gitlab({
    host: connection.endpoint.baseUrl,
    token: connection.token,
  })

  // GET /namespaces は所属グループと自分の個人 namespace を1回で返す。サブグループも
  // full_path に親を連結した形で平坦に含まれるので、`Groups.allSubgroups()` のような
  // 再帰呼び出しは行わない(サブグループの再帰的な展開はしない、という要件のため)。
  const namespaces = await client.Namespaces.all().catch((error) => {
    throw toGitlabConnectionError(error)
  })

  return namespaces.flatMap((namespace) => {
    const kind = toNamespaceKind(namespace.kind)
    // 個人 namespace が取得できなくても Namespace 一覧としては成立するため、
    // 未知の kind は例外にせずに読み飛ばす。
    if (kind === undefined) return []

    return [{ kind, path: namespace.full_path, label: namespace.name }]
  })
}

// GitLab の namespace kind は型上 string で、実際の値は "group" か "user"。
function toNamespaceKind(kind: string): Namespace["kind"] | undefined {
  if (kind === "group") return "organization"
  if (kind === "user") return "user"
  return undefined
}
