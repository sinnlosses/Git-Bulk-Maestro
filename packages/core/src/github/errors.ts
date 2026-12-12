import { z } from "zod"
import { ConnectionError, rateLimitedError } from "../platform/errors"
import {
  type WriteFailureKind,
  writeFailureError,
} from "../platform/write-failure"

// Octokit の RequestError は `response` を持たないことがあり、`headers` も欠けうる。
const githubRequestErrorSchema = z.object({
  status: z.number(),
  message: z.string(),
  response: z
    .object({ headers: z.record(z.string(), z.unknown()).catch({}) })
    .optional(),
})

type GithubRequestError = z.infer<typeof githubRequestErrorSchema>

function parseGithubRequestError(
  error: unknown,
): GithubRequestError | undefined {
  const parsed = githubRequestErrorSchema.safeParse(error)
  return parsed.success ? parsed.data : undefined
}

export function githubStatusOf(error: unknown): number | undefined {
  return parseGithubRequestError(error)?.status
}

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
  return createErrorOf(
    error,
    parseGithubRequestError(error),
    target,
    name,
    action,
  )
}

function createErrorOf(
  error: unknown,
  request: GithubRequestError | undefined,
  target: string,
  name: string,
  action: string,
): Error {
  if (isGithubRateLimited(request)) return rateLimitedError(error)
  const status = request?.status
  const detail = request?.message ?? ""
  let kind: WriteFailureKind | undefined
  if (status === 422) {
    kind = detail.includes("already exists") ? "conflict" : "rejected"
  } else if (status === 403 || status === 404) {
    kind = "forbidden"
  }
  if (kind === undefined) return connectionErrorOf(error, request)
  return writeFailureError({ kind, target, action, name, detail })
}

/**
 * CI の実行の開始の失敗を `core` の日本語の理由に変換する。422 で本文に `workflow_dispatch` を
 * 含めば、手動での開始を許可していない拒否。それ以外は `toGithubCreateError()` の分類。
 */
export function toGithubCiStartError(error: unknown, ref: string): Error {
  const request = parseGithubRequestError(error)
  const detail = request?.message ?? ""
  if (request?.status === 422 && detail.includes("workflow_dispatch")) {
    return writeFailureError({
      kind: "rejected",
      cause: "dispatchDisabled",
      target: CI_RUN_TARGET,
      action: CI_START_ACTION,
      name: ref,
      detail,
    })
  }
  return createErrorOf(error, request, CI_RUN_TARGET, ref, CI_START_ACTION)
}

const CI_RUN_TARGET = "CI の実行"
const CI_START_ACTION = "開始"

/**
 * GitHub はレートリミットの到達を 403 でも返す。403 は、応答ヘッダの `x-ratelimit-remaining` が
 * `0`、`retry-after` がある、文面が `rate limit` を含む、のどれかでレートリミットとみなす。
 */
function isGithubRateLimited(request: GithubRequestError | undefined): boolean {
  if (request === undefined) return false
  if (request.status === 429) return true
  if (request.status !== 403) return false
  const headers = request.response?.headers ?? {}
  return (
    String(headers["x-ratelimit-remaining"]) === "0" ||
    headers["retry-after"] !== undefined ||
    request.message.toLowerCase().includes("rate limit")
  )
}

/**
 * GitHub API 呼び出しの失敗を `ConnectionError` に変換する。`connection.ts` と
 * `namespaces.ts` の両方が同じ分類を使うため、ここに共通化してある。
 */
export function toGithubConnectionError(error: unknown): ConnectionError {
  return connectionErrorOf(error, parseGithubRequestError(error))
}

function connectionErrorOf(
  error: unknown,
  request: GithubRequestError | undefined,
): ConnectionError {
  if (isGithubRateLimited(request)) return rateLimitedError(error)
  const message = error instanceof Error ? error.message : String(error)

  if (request !== undefined) {
    if (request.status === 401 || request.status === 403) {
      return new ConnectionError(message, "unauthorized", { cause: error })
    }

    // @octokit/request は fetch 自体が失敗した場合(DNS解決不可・接続拒否など)も、
    // response を持たないステータス500の RequestError に包んで投げ直す
    // (node_modules の @octokit/request の fetch-wrapper.js を参照)。
    if (
      request.status === 500 &&
      "response" in request &&
      request.response === undefined
    ) {
      return new ConnectionError(message, "unreachable", { cause: error })
    }

    return new ConnectionError(message, "unknown", { cause: error })
  }

  return new ConnectionError(message, "unknown", { cause: error })
}
