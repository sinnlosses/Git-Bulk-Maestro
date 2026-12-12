import { describe, expect, it, vi } from "vitest"
import { verifyGithubConnection } from "./connection"
import { githubConnection } from "./testFixtures"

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

describe("verifyGithubConnection", () => {
  it("ユーザー名とスコープ・有効期限を取得できたら成功する", async () => {
    getAuthenticated.mockResolvedValueOnce({
      data: { login: "octocat" },
      headers: {
        "x-oauth-scopes": "repo, read:org",
        "github-authentication-token-expiration": "2030-01-01 00:00:00 UTC",
      },
    })

    const identity = await verifyGithubConnection(githubConnection())

    expect(identity.username).toBe("octocat")
    expect(identity.scopes).toEqual(["repo", "read:org"])
    expect(identity.expiresAt).toBe(
      new Date("2030-01-01 00:00:00 UTC").toISOString(),
    )
  })

  it("fine-grained PAT のようにスコープと有効期限が取得できなくても成功する", async () => {
    getAuthenticated.mockResolvedValueOnce({
      data: { login: "octocat" },
      headers: {},
    })

    const identity = await verifyGithubConnection(githubConnection())

    expect(identity.username).toBe("octocat")
    expect(identity.scopes).toBeUndefined()
    expect(identity.expiresAt).toBeUndefined()
  })
})
