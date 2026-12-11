import { ConnectionError } from "../platform/errors"
import {
  type WriteFailureKind,
  writeFailureError,
} from "../platform/write-failure"

/**
 * ref の作成の失敗を `core` の日本語の理由に変換する。422 は本文に `already exists` を含めば
 * 同名、それ以外は作成の拒否。403 と 404 は権限。分類できない失敗は `ConnectionError`。
 */
export function toGithubCreateError(
  error: unknown,
  target: string,
  name: string,
  action = "作成",
): Error {
  const status =
    error instanceof Error && "status" in error ? error.status : undefined
  const detail = error instanceof Error ? error.message : ""
  let kind: WriteFailureKind | undefined
  if (status === 422) {
    kind = detail.includes("already exists") ? "conflict" : "rejected"
  } else if (status === 403 || status === 404) {
    kind = "forbidden"
  }
  if (kind === undefined) return toGithubConnectionError(error)
  return writeFailureError({ kind, target, action, name, detail })
}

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
