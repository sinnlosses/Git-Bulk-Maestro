import { Gitlab } from "@gitbeaker/rest"
import type { Connection, ConnectionIdentity } from "../platform/adapter"
import { toGitlabConnectionError } from "./errors"

/**
 * GitLab への接続を確かめる。ユーザー名が取得できたことをもって成功とし、スコープと
 * 有効期限は取得できた場合だけ埋める。失敗は `ConnectionError` を投げる。
 */
export async function verifyGitlabConnection(
  connection: Connection,
): Promise<ConnectionIdentity> {
  const client = new Gitlab({
    host: connection.endpoint.baseUrl,
    token: connection.token,
  })

  const user = await client.Users.showCurrentUser().catch((error) => {
    throw toGitlabConnectionError(error)
  })

  const { scopes, expiresAt } = await readTokenDetails(client)

  return {
    username: user.username,
    scopes,
    expiresAt,
  }
}

// 自身のトークンを照会する API(GET /personal_access_tokens/self)に依存する。OAuth
// トークンなど、この API でスコープ・有効期限を返さないトークン種別もあるため、失敗しても
// 接続テスト自体は失敗させず、両方 undefined のまま返す。
async function readTokenDetails(
  client: Gitlab,
): Promise<Pick<ConnectionIdentity, "scopes" | "expiresAt">> {
  return client.PersonalAccessTokens.show()
    .then((token) => ({
      scopes: token.scopes,
      expiresAt: readExpiresAt(token.expires_at),
    }))
    .catch(() => ({ scopes: undefined, expiresAt: undefined }))
}

// expires_at は "2030-01-01" のような日付だけの値で、GitHub(日時)と形が揃わないため日時に
// 変換する(日付だけの ISO 8601 は UTC の 0 時として解釈される)。解釈できない値は有効期限が
// 無いものとして扱う。
function readExpiresAt(value: string | undefined): string | undefined {
  if (value === undefined) return undefined

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}
