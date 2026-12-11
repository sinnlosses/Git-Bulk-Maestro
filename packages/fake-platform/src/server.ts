import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http"
import { CONTROL_PREFIX, handleControl, type StateHolder } from "./control"
import { githubSurface } from "./github"
import { gitlabSurface } from "./gitlab"
import {
  type FakeRequest,
  type FakeResponse,
  preflightHeaders,
  readJsonBody,
  type Surface,
  writeResponse,
} from "./http"
import { DEFAULT_SEED, type PlatformSeed } from "./seed"
import { buildState } from "./state"
import { FAKE_PLATFORM_TOKEN } from "./token"

export type SurfaceKind = "github" | "gitlab"

const SURFACES: Readonly<Record<SurfaceKind, Surface>> = {
  github: githubSurface,
  gitlab: gitlabSurface,
}

export interface StartFakePlatformOptions {
  /** 既定は 0(空いているポートを OS に選ばせる)。 */
  port?: number
  /** 既定は `127.0.0.1`。 */
  hostname?: string
  /** 既定は `DEFAULT_SEED`。リセットもこの種データへ戻す。 */
  seed?: PlatformSeed
}

export interface FakePlatform {
  /** `http://127.0.0.1:<port>` の形。末尾に `/` を付けない。 */
  url: string
  token: string
  /**
   * 面の接続先。GitHub は Octokit の `baseUrl`、GitLab は Gitbeaker の `host` にそのまま渡す
   * (どちらも `PlatformEndpoint.baseUrl` に入れる値)。
   */
  baseUrlOf: (kind: SurfaceKind) => string
  close: () => Promise<void>
}

function stripPrefix(path: string, prefix: string): string | undefined {
  if (path === prefix) return "/"
  return path.startsWith(`${prefix}/`) ? path.slice(prefix.length) : undefined
}

function originOf(request: IncomingMessage): string | undefined {
  const origin = request.headers.origin
  return typeof origin === "string" ? origin : undefined
}

async function route(
  incoming: IncomingMessage,
  holder: StateHolder,
): Promise<FakeResponse> {
  const method = incoming.method ?? "GET"
  const url = new URL(incoming.url ?? "/", "http://fake-platform.invalid")

  if (method === "OPTIONS") {
    return { status: 204, headers: preflightHeaders(originOf(incoming)) }
  }

  let body: unknown
  try {
    body = await readJsonBody(incoming)
  } catch {
    return { status: 400, body: { message: "本文を JSON として読めません" } }
  }

  // 応答に載せる URL は、クライアントが接続に使ったホスト名で組み立てる(`localhost` で
  // 接続したブラウザに `127.0.0.1` の URL を返さない)。
  const host = incoming.headers.host ?? "127.0.0.1"
  const request = (prefix: string, path: string): FakeRequest => ({
    method,
    baseUrl: `http://${host}${prefix}`,
    path,
    query: url.searchParams,
    headers: incoming.headers,
    body,
  })

  const controlPath = stripPrefix(url.pathname, CONTROL_PREFIX)
  if (controlPath !== undefined) {
    return handleControl(request(CONTROL_PREFIX, controlPath), holder)
  }

  for (const surface of Object.values(SURFACES)) {
    const path = stripPrefix(url.pathname, surface.prefix)
    if (path === undefined) continue
    return (
      surface.authenticate(incoming.headers) ??
      (holder.rateLimited ? surface.rateLimited() : undefined) ??
      surface.handle(request(surface.prefix, path), holder.current) ??
      surface.notFound()
    )
  }

  return { status: 404, body: { message: "Not Found" } }
}

/**
 * 偽プラットフォームを起動する。状態はメモリにだけ持ち、起動ごとに種データから作り直す。
 * 使い終わったら `close()` を呼ぶ。
 */
export async function startFakePlatform(
  options: StartFakePlatformOptions = {},
): Promise<FakePlatform> {
  const seed = options.seed ?? DEFAULT_SEED
  const holder: StateHolder = {
    current: buildState(seed),
    rateLimited: false,
    reset: () => {
      holder.current = buildState(seed)
      holder.rateLimited = false
    },
  }

  const server = createServer(
    (incoming: IncomingMessage, outgoing: ServerResponse) => {
      route(incoming, holder).then(
        (response) => writeResponse(outgoing, response, originOf(incoming)),
        (error: unknown) =>
          writeResponse(
            outgoing,
            { status: 500, body: { message: String(error) } },
            originOf(incoming),
          ),
      )
    },
  )

  const hostname = options.hostname ?? "127.0.0.1"
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject)
    server.listen(options.port ?? 0, hostname, () => {
      server.off("error", reject)
      resolve()
    })
  })

  const address = server.address()
  if (address === null || typeof address === "string") {
    throw new Error(`待ち受けのアドレスを取得できません: ${String(address)}`)
  }
  const url = `http://${hostname}:${address.port}`

  return {
    url,
    token: FAKE_PLATFORM_TOKEN,
    baseUrlOf: (kind) => `${url}${SURFACES[kind].prefix}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections()
        server.close((error) => (error ? reject(error) : resolve()))
      }),
  }
}
