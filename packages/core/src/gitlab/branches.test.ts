import { GitbeakerRequestError } from "@gitbeaker/rest"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { RepositoryRef } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { createGitlabBranch, findGitlabBranch } from "./branches"

const { show, create } = vi.hoisted(() => ({
  show: vi.fn(),
  create: vi.fn(),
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

  class Gitlab {
    Branches = { show, create }
  }

  return { Gitlab, GitbeakerRequestError }
})

function requestError(status: number, message = "error") {
  return new GitbeakerRequestError(message, {
    cause: { description: message, request: {}, response: { status } },
  })
}

function connection(): Connection {
  return {
    endpoint: { kind: "gitlab", baseUrl: "https://gitlab.example.com" },
    token: "gl-token",
  }
}

const repository: RepositoryRef = { namespace: "acme", name: "widgets" }

const mainBranch = {
  name: "main",
  commit: { id: "sha-main" },
  web_url: "https://gitlab.example.com/acme/widgets/-/tree/main",
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("findGitlabBranch", () => {
  it("ブランチを返す", async () => {
    show.mockResolvedValueOnce(mainBranch)
    expect(await findGitlabBranch(connection(), repository, "main")).toEqual({
      name: "main",
      commitSha: "sha-main",
      webUrl: "https://gitlab.example.com/acme/widgets/-/tree/main",
    })
    expect(show).toHaveBeenCalledWith("acme/widgets", "main")
  })

  it("404 なら undefined", async () => {
    show.mockRejectedValueOnce(requestError(404))
    expect(
      await findGitlabBranch(connection(), repository, "nope"),
    ).toBeUndefined()
  })
})

describe("createGitlabBranch", () => {
  it("元ブランチから作成し、ページの URL を返す", async () => {
    show.mockResolvedValueOnce(mainBranch)
    create.mockResolvedValueOnce({
      name: "release/x",
      commit: { id: "sha-main" },
      web_url: "https://gitlab.example.com/acme/widgets/-/tree/release/x",
    })

    const created = await createGitlabBranch(
      connection(),
      repository,
      "release/x",
      "main",
    )

    expect(create).toHaveBeenCalledWith("acme/widgets", "release/x", "main")
    expect(created).toEqual({
      name: "release/x",
      commitSha: "sha-main",
      webUrl: "https://gitlab.example.com/acme/widgets/-/tree/release/x",
    })
  })

  it("元ブランチが無ければ作成を呼ばない", async () => {
    show.mockRejectedValueOnce(requestError(404))

    await expect(
      createGitlabBranch(connection(), repository, "release/x", "develop"),
    ).rejects.toThrow("元ブランチがありません: develop")
    expect(create).not.toHaveBeenCalled()
  })

  it("同名のブランチがあれば理由を日本語にする", async () => {
    show.mockResolvedValueOnce(mainBranch)
    create.mockRejectedValueOnce(requestError(400, "Branch already exists"))

    await expect(
      createGitlabBranch(connection(), repository, "release/x", "main"),
    ).rejects.toThrow("同名のブランチが既にあります: release/x")
  })

  it("権限が無ければ理由を日本語にする", async () => {
    show.mockResolvedValueOnce(mainBranch)
    create.mockRejectedValueOnce(requestError(403))

    await expect(
      createGitlabBranch(connection(), repository, "release/x", "main"),
    ).rejects.toThrow("ブランチを作成する権限がありません")
  })
})
