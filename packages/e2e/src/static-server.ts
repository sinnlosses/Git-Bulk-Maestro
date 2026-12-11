import { existsSync, readFileSync, statSync } from "node:fs"
import { createServer } from "node:http"
import { extname, join, normalize } from "node:path"
import { fileURLToPath } from "node:url"
import { WEB_PORT } from "./origins"

const ROOT = fileURLToPath(new URL("../../web/out", import.meta.url))

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
}

if (!existsSync(join(ROOT, "index.html"))) {
  console.error(
    "packages/web/out がありません。Web のビルド(pnpm --filter @git-bulk-maestro/web build)が必要です。",
  )
  process.exit(1)
}

function isFile(path: string): boolean {
  return existsSync(path) && statSync(path).isFile()
}

/** ルートの外を指すパスとデコードに失敗したパスは `undefined`。 */
function resolveFile(pathname: string): string | undefined {
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return undefined
  }
  const actual = normalize(join(ROOT, decoded))
  if (actual !== ROOT && !actual.startsWith(`${ROOT}/`)) return undefined
  return [actual, `${actual}.html`, join(actual, "index.html")].find(isFile)
}

function send(
  response: import("node:http").ServerResponse,
  status: number,
  file: string,
): void {
  response.writeHead(status, {
    "Content-Type": CONTENT_TYPES[extname(file)] ?? "application/octet-stream",
  })
  response.end(readFileSync(file))
}

createServer((request, response) => {
  const { pathname } = new URL(request.url ?? "/", "http://static.invalid")
  const file = resolveFile(pathname)
  if (file !== undefined) {
    send(response, 200, file)
    return
  }
  send(response, 404, join(ROOT, "404.html"))
}).listen(WEB_PORT, "127.0.0.1")
