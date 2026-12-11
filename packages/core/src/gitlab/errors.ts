import {
  GitbeakerRequestError,
  GitbeakerRetryError,
  GitbeakerTimeoutError,
} from "@gitbeaker/rest"
import { ConnectionError } from "../platform/errors"
import {
  type WriteFailureKind,
  writeFailureError,
} from "../platform/write-failure"

/**
 * ブランチ・タグ・変更リクエストの作成の失敗を `core` の日本語の理由に変換する。409 は同名、
 * 400 と 422 は本文に `already exists` を含めば同名、それ以外は作成の拒否。403 は権限。
 * 分類できない失敗は `ConnectionError`。
 */
export function toGitlabCreateError(
  error: unknown,
  target: string,
  name: string,
  action = "作成",
): Error {
  const status =
    error instanceof GitbeakerRequestError
      ? error.cause?.response.status
      : undefined
  const detail = error instanceof Error ? error.message : ""
  let kind: WriteFailureKind | undefined
  if (status === 409) {
    kind = "conflict"
  } else if (status === 400 || status === 422) {
    kind = detail.includes("already exists") ? "conflict" : "rejected"
  } else if (status === 403) {
    kind = "forbidden"
  }
  if (kind === undefined) return toGitlabConnectionError(error)
  return writeFailureError({ kind, target, action, name, detail })
}

/**
 * GitLab API 呼び出しの失敗を `ConnectionError` に変換する。`connection.ts` と
 * `namespaces.ts` の両方が同じ分類を使うため、ここに共通化してある。
 */
export function toGitlabConnectionError(error: unknown): ConnectionError {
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
