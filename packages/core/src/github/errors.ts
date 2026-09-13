import { ConnectionError } from "../platform/errors"

/**
 * GitHub API 呼び出しの失敗を `ConnectionError` に変換する。`connection.ts` と
 * `namespaces.ts` の両方が同じ分類を使うため、ここに共通化してある。
 */
export function toGithubConnectionError(error: unknown): ConnectionError {
  const message = error instanceof Error ? error.message : String(error)

  if (
    error instanceof Error &&
    "status" in error &&
    typeof error.status === "number"
  ) {
    if (error.status === 401 || error.status === 403) {
      return new ConnectionError(message, "unauthorized", { cause: error })
    }

    // @octokit/request は fetch 自体が失敗した場合(DNS解決不可・接続拒否など)も、
    // response を持たないステータス500の RequestError に包んで投げ直す
    // (node_modules の @octokit/request の fetch-wrapper.js を参照)。
    if (
      error.status === 500 &&
      "response" in error &&
      error.response === undefined
    ) {
      return new ConnectionError(message, "unreachable", { cause: error })
    }

    return new ConnectionError(message, "unknown", { cause: error })
  }

  return new ConnectionError(message, "unknown", { cause: error })
}
