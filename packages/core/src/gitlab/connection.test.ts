import { describe, expect, it, vi } from "vitest"
import { verifyGitlabConnection } from "./connection"
import { gitlabConnection } from "./testFixtures"

const { showCurrentUser, showToken } = vi.hoisted(() => ({
  showCurrentUser: vi.fn(),
  showToken: vi.fn(),
}))

vi.mock("@gitbeaker/rest", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@gitbeaker/rest")>()),
  Gitlab: class {
    Users = { showCurrentUser }
    PersonalAccessTokens = { show: showToken }
  },
}))

describe("verifyGitlabConnection", () => {
  it("ユーザー名とスコープ・有効期限を取得できたら成功する", async () => {
    showCurrentUser.mockResolvedValueOnce({ username: "octocat" })
    showToken.mockResolvedValueOnce({
      scopes: ["read_api"],
      expires_at: "2030-01-01",
    })

    const identity = await verifyGitlabConnection(gitlabConnection())

    expect(identity.username).toBe("octocat")
    expect(identity.scopes).toEqual(["read_api"])
    expect(identity.expiresAt).toBe("2030-01-01T00:00:00.000Z")
  })

  it("トークン照会が失敗してもスコープ・有効期限がundefinedのまま成功する", async () => {
    showCurrentUser.mockResolvedValueOnce({ username: "octocat" })
    showToken.mockRejectedValueOnce(
      new Error("this token does not support self-lookup"),
    )

    const identity = await verifyGitlabConnection(gitlabConnection())

    expect(identity.username).toBe("octocat")
    expect(identity.scopes).toBeUndefined()
    expect(identity.expiresAt).toBeUndefined()
  })
})
