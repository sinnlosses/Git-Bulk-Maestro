import {
  GitbeakerRequestError,
  GitbeakerRetryError,
  GitbeakerTimeoutError,
  Gitlab,
} from "@gitbeaker/rest"
import type { Connection, ConnectionIdentity } from "../platform/adapter"
import { ConnectionError } from "../platform/errors"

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
    throw toConnectionError(error)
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
    .then((token) => ({ scopes: token.scopes, expiresAt: token.expires_at }))
    .catch(() => ({ scopes: undefined, expiresAt: undefined }))
}

function toConnectionError(error: unknown): ConnectionError {
  const message = error instanceof Error ? error.message : String(error)

  if (error instanceof GitbeakerRequestError) {
    const status = error.cause?.response.status
    if (status === 401 || status === 403) {
      return new ConnectionError(message, "unauthorized", { cause: error })
    }
    return new ConnectionError(message, "unknown", { cause: error })
  }

  // タイムアウトは到達不可の一種として扱う。リトライ上限超過は応答自体は得られているので
  // unknown に倒す。それ以外(fetch 自体の失敗など)は @gitbeaker/rest が素の例外を
  // そのまま投げ直す(node_modules の @gitbeaker/rest の defaultRequestHandler を参照)ため、
  // unreachable として扱う。
  if (error instanceof GitbeakerTimeoutError) {
    return new ConnectionError(message, "unreachable", { cause: error })
  }

  if (error instanceof GitbeakerRetryError) {
    return new ConnectionError(message, "unknown", { cause: error })
  }

  return new ConnectionError(message, "unreachable", { cause: error })
}
