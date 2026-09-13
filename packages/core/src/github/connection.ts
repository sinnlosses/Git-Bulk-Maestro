import { Octokit } from "@octokit/rest"
import type { Connection, ConnectionIdentity } from "../platform/adapter"
import { toGithubConnectionError } from "./errors"

/**
 * GitHub への接続を確かめる。ユーザー名が取得できたことをもって成功とし、スコープと
 * 有効期限は取得できた場合だけ埋める。失敗は `ConnectionError` を投げる。
 */
export async function verifyGithubConnection(
  connection: Connection,
): Promise<ConnectionIdentity> {
  const client = new Octokit({
    auth: connection.token,
    baseUrl: connection.endpoint.baseUrl,
  })

  const response = await client.rest.users.getAuthenticated().catch((error) => {
    throw toGithubConnectionError(error)
  })

  return {
    username: response.data.login,
    scopes: readScopes(response.headers["x-oauth-scopes"]),
    expiresAt: readExpiresAt(
      response.headers["github-authentication-token-expiration"],
    ),
  }
}

// classic PAT はこのヘッダにスコープをカンマ区切りで返すが、fine-grained PAT には無い。
function readScopes(header: string | undefined): readonly string[] | undefined {
  if (header === undefined || header.trim().length === 0) return undefined

  return header
    .split(",")
    .map((scope) => scope.trim())
    .filter((scope) => scope.length > 0)
}

// ヘッダの値は "2030-01-01 00:00:00 UTC" のような形式で ISO 8601 ではないため変換する。
// 解釈できない値が来ても接続テスト自体は失敗させず、有効期限が無いものとして扱う。
function readExpiresAt(
  header: string | number | undefined,
): string | undefined {
  if (typeof header !== "string") return undefined

  const date = new Date(header)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}
