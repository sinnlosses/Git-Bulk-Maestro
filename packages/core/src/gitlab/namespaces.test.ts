import { GitbeakerRequestError } from "@gitbeaker/rest"
import { describe, expect, it, vi } from "vitest"
import type { Connection } from "../platform/adapter"
import { ConnectionError } from "../platform/errors"
import { listGitlabNamespaces } from "./namespaces"

const { all } = vi.hoisted(() => ({
  all: vi.fn(),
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
    Namespaces = { all }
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

describe("listGitlabNamespaces", () => {
  it("所属グループと個人namespaceが返る", async () => {
    all.mockResolvedValueOnce([
      { kind: "group", full_path: "acme", name: "Acme" },
      { kind: "group", full_path: "acme/platform", name: "Platform" },
      { kind: "user", full_path: "octocat", name: "octocat" },
    ])

    const namespaces = await listGitlabNamespaces(connection())

    expect(namespaces).toEqual([
      { kind: "organization", path: "acme", label: "Acme" },
      { kind: "organization", path: "acme/platform", label: "Platform" },
      { kind: "user", path: "octocat", label: "octocat" },
    ])
  })

  it("サブグループの再帰取得を要求していない", async () => {
    all.mockResolvedValueOnce([])

    await listGitlabNamespaces(connection())

    // 再帰取得や子グループ展開を有効にするオプションを一切渡していないことを確かめる。
    expect(all).toHaveBeenLastCalledWith()
  })

  it("未知のkindのnamespaceは読み飛ばす", async () => {
    all.mockResolvedValueOnce([
      { kind: "project", full_path: "unknown", name: "unknown" },
    ])

    const namespaces = await listGitlabNamespaces(connection())

    expect(namespaces).toEqual([])
  })

  it("401を返すとConnectionErrorのkindがunauthorizedになる", async () => {
    all.mockRejectedValueOnce(
      new GitbeakerRequestError("Unauthorized", {
        cause: {
          description: "Unauthorized",
          request: {},
          response: { status: 401 },
        },
      }),
    )

    const promise = listGitlabNamespaces(connection())

    await expect(promise).rejects.toBeInstanceOf(ConnectionError)
    await expect(promise).rejects.toMatchObject({ kind: "unauthorized" })
  })
})
