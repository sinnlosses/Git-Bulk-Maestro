import { describe, expect, it, vi } from "vitest"
import type { Connection } from "../platform/adapter"
import { ConnectionError } from "../platform/errors"
import { verifyGithubConnection } from "./connection"

const { getAuthenticated } = vi.hoisted(() => ({
  getAuthenticated: vi.fn(),
}))

vi.mock("@octokit/rest", () => ({
  Octokit: class {
    rest = {
      users: {
        getAuthenticated,
      },
    }
  },
}))

function connection(): Connection {
  return {
    endpoint: { kind: "github", baseUrl: "https://api.github.com" },
    token: "gh-token",
  }
}

describe("verifyGithubConnection", () => {
  it("ユーザー名とスコープ・有効期限を取得できたら成功する", async () => {
    getAuthenticated.mockResolvedValueOnce({
      data: { login: "octocat" },
      headers: {
        "x-oauth-scopes": "repo, read:org",
        "github-authentication-token-expiration": "2030-01-01 00:00:00 UTC",
      },
    })

    const identity = await verifyGithubConnection(connection())

    expect(identity.username).toBe("octocat")
    expect(identity.scopes).toEqual(["repo", "read:org"])
    expect(identity.expiresAt).toBe(
      new Date("2030-01-01 00:00:00 UTC").toISOString(),
    )
  })

  it("401を返すとConnectionErrorのkindがunauthorizedになる", async () => {
    const error = Object.assign(new Error("Bad credentials"), { status: 401 })
    getAuthenticated.mockRejectedValueOnce(error)

    const promise = verifyGithubConnection(connection())

    await expect(promise).rejects.toBeInstanceOf(ConnectionError)
    await expect(promise).rejects.toMatchObject({ kind: "unauthorized" })
  })

  it("fine-grained PAT のようにスコープと有効期限が取得できなくても成功する", async () => {
    getAuthenticated.mockResolvedValueOnce({
      data: { login: "octocat" },
      headers: {},
    })

    const identity = await verifyGithubConnection(connection())

    expect(identity.username).toBe("octocat")
    expect(identity.scopes).toBeUndefined()
    expect(identity.expiresAt).toBeUndefined()
  })
})
