import type {
  IncomingHttpHeaders,
  IncomingMessage,
  ServerResponse,
} from "node:http"
import type { PlatformState } from "./state"

/** 経路の振り分けを済ませたリクエスト。`path` は面の接頭辞を除いた残り。 */
export interface FakeRequest {
  method: string
  /** 面の接続先(`http://<host>/github` など)。応答に載せる URL の組み立てに使う。 */
  baseUrl: string
  path: string
  query: URLSearchParams
  headers: IncomingHttpHeaders
  body: unknown
}

export interface FakeResponse {
  status: number
  /** `undefined` なら本文を返さない。 */
  body?: unknown
  headers?: Readonly<Record<string, string>>
}

/**
 * 1つの接頭辞の下を受け持つ面。`state` は呼ぶたびに今の状態を渡す(リセットで差し替わるため、
 * 面の側で保持しない)。
 */
export interface Surface {
  /** `/github` のような、先頭が `/` で末尾に `/` を付けない接頭辞。 */
  prefix: string
  /** 受け付けないトークンなら、返す 401 の応答。受け付けるなら `undefined`。 */
  authenticate: (headers: IncomingHttpHeaders) => FakeResponse | undefined
  /** 受け持たない経路なら `undefined`。 */
  handle: (
    request: FakeRequest,
    state: PlatformState,
  ) => FakeResponse | undefined
  notFound: () => FakeResponse
  /** レートリミットに達した状態で、トークンを確かめたあとのリクエストに返す応答。 */
  rateLimited: () => FakeResponse
}

// ブラウザの fetch が読めるようにする応答ヘッダ。ページング・トークン・レートリミットの情報を
// アダプタが読む。
const EXPOSED_HEADERS = [
  "X-RateLimit-Remaining",
  "X-RateLimit-Reset",
  "Retry-After",
  "Link",
  "X-Total",
  "X-Total-Pages",
  "X-Page",
  "X-Per-Page",
  "X-Next-Page",
  "X-Prev-Page",
  "X-OAuth-Scopes",
  "GitHub-Authentication-Token-Expiration",
]

// SDK がブラウザから送るヘッダ。`PRIVATE-TOKEN` は GitLab のトークンの置き場。
const ALLOWED_HEADERS = [
  "Authorization",
  "PRIVATE-TOKEN",
  "Content-Type",
  "Accept",
  "User-Agent",
  "X-GitHub-Api-Version",
]

const ALLOWED_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]

/** `Origin` が付いたリクエストに返す CORS のヘッダ。付いていなければ空。 */
export function corsHeaders(
  origin: string | undefined,
): Record<string, string> {
  if (origin === undefined) return {}
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Expose-Headers": EXPOSED_HEADERS.join(", "),
    Vary: "Origin",
  }
}

/** プリフライト(`OPTIONS`)に返す CORS のヘッダ。 */
export function preflightHeaders(
  origin: string | undefined,
): Record<string, string> {
  return {
    ...corsHeaders(origin),
    "Access-Control-Allow-Methods": ALLOWED_METHODS.join(", "),
    "Access-Control-Allow-Headers": ALLOWED_HEADERS.join(", "),
    "Access-Control-Max-Age": "600",
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** クエリの値を正の整数として読む。無い・読めないときは `fallback`。 */
export function positiveInteger(
  value: string | null,
  fallback: number,
): number {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

/** 経路に一致したときの呼び出し。`param(name)` は `:name` で捕まえた値(`decodeURIComponent` 済み)。 */
export interface RouteCall {
  request: FakeRequest
  param: (name: string) => string
}

export interface Route<Context> {
  method: string
  pattern: URLPattern
  handler: (call: RouteCall, context: Context) => FakeResponse
}

/**
 * `path` は `URLPattern` の書き方(`/repos/:owner/:repo/branches/:branch+`)。SDK はパスの変数を
 * `encodeURIComponent` するので、`release/2026-07` は1つの区切りで届く。
 */
export function route<Context>(
  method: string,
  path: string,
  handler: Route<Context>["handler"],
): Route<Context> {
  return { method, pattern: new URLPattern({ pathname: path }), handler }
}

/** 最初に一致した経路の応答。どれにも一致しなければ `undefined`。 */
export function dispatch<Context>(
  routes: readonly Route<Context>[],
  request: FakeRequest,
  context: Context,
): FakeResponse | undefined {
  for (const { method, pattern, handler } of routes) {
    if (method !== request.method) continue
    const groups = pattern.exec({ pathname: request.path })?.pathname.groups
    if (groups === undefined) continue
    const param = (name: string) => decodeURIComponent(groups[name] ?? "")
    return handler({ request, param }, context)
  }
  return undefined
}

const MAX_PER_PAGE = 100

/** `per_page` を読む。上限は 100。 */
export function perPageOf(
  request: FakeRequest,
  defaultPerPage: number,
): number {
  return Math.min(
    positiveInteger(request.query.get("per_page"), defaultPerPage),
    MAX_PER_PAGE,
  )
}

/** `page`・`per_page` で切り出した結果。`Link` の組み立ては面の側に残す。 */
export function pageWindow(
  request: FakeRequest,
  items: readonly unknown[],
  defaultPerPage: number,
) {
  const perPage = perPageOf(request, defaultPerPage)
  const page = positiveInteger(request.query.get("page"), 1)
  return {
    perPage,
    page,
    lastPage: Math.max(1, Math.ceil(items.length / perPage)),
    body: items.slice((page - 1) * perPage, page * perPage),
  }
}

/** `target` ページを指す `Link` ヘッダの1要素。 */
export function pageLink(
  request: FakeRequest,
  perPage: number,
  target: number,
  rel: string,
): string {
  const query = new URLSearchParams(request.query)
  query.set("page", `${target}`)
  query.set("per_page", `${perPage}`)
  return `<${request.baseUrl}${request.path}?${query}>; rel="${rel}"`
}

/** 本文を JSON として読む。空なら `undefined`。JSON として読めなければ例外を投げる。 */
export async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  const text = Buffer.concat(chunks).toString("utf8")
  if (text.trim().length === 0) return undefined
  return JSON.parse(text)
}

export function writeResponse(
  response: ServerResponse,
  fake: FakeResponse,
  origin: string | undefined,
): void {
  const headers: Record<string, string> = {
    ...corsHeaders(origin),
    ...fake.headers,
  }
  if (fake.body === undefined) {
    response.writeHead(fake.status, headers)
    response.end()
    return
  }
  response.writeHead(fake.status, {
    ...headers,
    "Content-Type": "application/json; charset=utf-8",
  })
  response.end(JSON.stringify(fake.body))
}
