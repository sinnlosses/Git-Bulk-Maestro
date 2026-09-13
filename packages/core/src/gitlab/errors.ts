import {
  GitbeakerRequestError,
  GitbeakerRetryError,
  GitbeakerTimeoutError,
} from "@gitbeaker/rest"
import { ConnectionError } from "../platform/errors"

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
