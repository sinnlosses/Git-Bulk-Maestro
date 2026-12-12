import type { Connection } from "../platform/adapter"

export function githubConnection(): Connection {
  return {
    endpoint: { kind: "github", baseUrl: "https://api.github.com" },
    token: "gh-token",
  }
}

export function githubRequestError(
  status: number,
  message: string,
  headers: Record<string, string> = {},
): Error {
  return Object.assign(new Error(message), { status, response: { headers } })
}
