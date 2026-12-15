import {
  createRequesterFn,
  GitbeakerRequestError,
  GitbeakerTimeoutError,
  getMatchingRateLimiter,
  type RequestHandlerFn,
} from "@gitbeaker/requester-utils"

// `core` は DOM の型を持たない(tsconfig の lib が ES2022 のみ)ので、使う面だけを宣言する。
interface FetchResponse {
  ok: boolean
  status: number
  headers: {
    get(name: string): string | null
    entries(): IterableIterator<[string, string]>
  }
  json(): Promise<unknown>
  text(): Promise<string>
  blob(): Promise<unknown>
}
type FetchFn = (
  url: string,
  init: Record<string, unknown>,
) => Promise<FetchResponse>

async function parseBody(response: FetchResponse): Promise<unknown> {
  const contentType = (response.headers.get("content-type") ?? "")
    .split(";")[0]
    ?.trim()
  if (contentType === "application/json") {
    return (await response.json()) || {}
  }
  if (contentType?.startsWith("text/")) return (await response.text()) || ""
  return response.blob()
}

async function failedRequestError(
  url: string,
  init: Record<string, unknown>,
  response: FetchResponse,
): Promise<GitbeakerRequestError> {
  const content = await response.text()
  let description = content
  if (response.headers.get("Content-Type")?.includes("application/json")) {
    const output = JSON.parse(content)
    const property = output?.error || output?.message || ""
    description =
      typeof property === "string" ? property : JSON.stringify(property)
  }
  return new GitbeakerRequestError(description, {
    cause: { description, request: { url, ...init }, response },
  } as never)
}

/**
 * 再試行も待機もせず、ok でない応答は応答を持つ `GitbeakerRequestError` として即座に投げる。
 * SDK 既定の handler は 429 を `Retry-After` の秒数だけ待って最大10回再試行するため、
 * `Retry-After: 60` だと約5分待ったあと `GitbeakerTimeoutError` になる。
 */
const requestHandler: RequestHandlerFn = async (endpoint, options) => {
  const {
    rateLimiters,
    prefixUrl,
    searchParams,
    method,
    headers,
    body,
    signal,
  } = options ?? {}
  const rateLimit = getMatchingRateLimiter(endpoint, rateLimiters, method)
  const base = (prefixUrl ?? "").replace(/\/+$/, "")
  const path = endpoint.replace(/^\/+/, "")
  const url = `${base}/${path}${searchParams ? `?${searchParams}` : ""}`
  const init = { method, headers, body, signal }
  const fetchFn = (globalThis as unknown as { fetch: FetchFn }).fetch

  await rateLimit()
  const response = await fetchFn(url, init).catch((error: unknown) => {
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    ) {
      throw new GitbeakerTimeoutError("Query timeout was reached")
    }
    throw error
  })
  if (!response.ok) throw await failedRequestError(url, init, response)
  const { status } = response
  return {
    body: status === 204 ? null : await parseBody(response),
    headers: Object.fromEntries(response.headers.entries()),
    status,
  } as never
}

export const gitlabRequesterFn = createRequesterFn(
  (_, requestOptions) => Promise.resolve(requestOptions),
  requestHandler,
)
