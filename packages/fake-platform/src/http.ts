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
