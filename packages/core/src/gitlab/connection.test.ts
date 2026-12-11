import { GitbeakerRequestError } from "@gitbeaker/rest"
import { describe, expect, it, vi } from "vitest"
import type { Connection } from "../platform/adapter"
import { ConnectionError } from "../platform/errors"
import { verifyGitlabConnection } from "./connection"

const { showCurrentUser, showToken } = vi.hoisted(() => ({
  showCurrentUser: vi.fn(),
  showToken: vi.fn(),
}))

vi.mock("@gitbeaker/rest", () => {
  class GitbeakerRequestError extends Error {
    cause?: { response: { status: number } }

    constructor(
      message: string,
      options?: { cause?: { response: { status: number } } },
    ) {
      super(message)
      this.cause = options?.cause
    }
  }

  class GitbeakerTimeoutError extends Error {}
  class GitbeakerRetryError extends Error {}

  class Gitlab {
    Users = { showCurrentUser }
    PersonalAccessTokens = { show: showToken }
  }

  return {
    Gitlab,
    GitbeakerRequestError,
    GitbeakerTimeoutError,
    GitbeakerRetryError,
  }
})

function connection(): Connection {
  return {
    endpoint: { kind: "gitlab", baseUrl: "https://gitlab.example.com" },
    token: "gl-token",
  }
}

describe("verifyGitlabConnection", () => {
  it("ユーザー名とスコープ・有効期限を取得できたら成功する", async () => {
    showCurrentUser.mockResolvedValueOnce({ username: "octocat" })
    showToken.mockResolvedValueOnce({
      scopes: ["read_api"],
      expires_at: "2030-01-01",
    })

    const identity = await verifyGitlabConnection(connection())

    expect(identity.username).toBe("octocat")
    expect(identity.scopes).toEqual(["read_api"])
    expect(identity.expiresAt).toBe("2030-01-01T00:00:00.000Z")
  })

  it("401を返すとConnectionErrorのkindがunauthorizedになる", async () => {
    showCurrentUser.mockRejectedValueOnce(
      new GitbeakerRequestError("Unauthorized", {
        cause: {
          description: "Unauthorized",
          request: {},
          response: { status: 401 },
        },
      }),
    )

    const promise = verifyGitlabConnection(connection())

    await expect(promise).rejects.toBeInstanceOf(ConnectionError)
    await expect(promise).rejects.toMatchObject({ kind: "unauthorized" })
  })

  it("トークン照会が失敗してもスコープ・有効期限がundefinedのまま成功する", async () => {
    showCurrentUser.mockResolvedValueOnce({ username: "octocat" })
    showToken.mockRejectedValueOnce(
      new Error("this token does not support self-lookup"),
    )

    const identity = await verifyGitlabConnection(connection())

    expect(identity.username).toBe("octocat")
    expect(identity.scopes).toBeUndefined()
    expect(identity.expiresAt).toBeUndefined()
  })
})
