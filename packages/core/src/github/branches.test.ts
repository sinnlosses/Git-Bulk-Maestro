import { beforeEach, describe, expect, it, vi } from "vitest"
import type { RepositoryRef } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { createGithubBranch, findGithubBranch } from "./branches"

const { getBranch, createRef } = vi.hoisted(() => ({
  getBranch: vi.fn(),
  createRef: vi.fn(),
}))

vi.mock("@octokit/rest", () => ({
  Octokit: class {
    rest = {
      repos: { getBranch },
      git: { createRef },
    }
  },
}))

function httpError(status: number, message = "error"): Error {
  return Object.assign(new Error(message), { status, response: {} })
}

function connection(): Connection {
  return {
    endpoint: { kind: "github", baseUrl: "https://api.github.com" },
    token: "gh-token",
  }
}

const repository: RepositoryRef = { namespace: "acme", name: "widgets" }

function mainBranch() {
  return {
    data: {
      name: "main",
      commit: { sha: "sha-main" },
      _links: { html: "https://github.com/acme/widgets/tree/main" },
    },
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("findGithubBranch", () => {
  it("ブランチを返す", async () => {
    getBranch.mockResolvedValueOnce(mainBranch())
    expect(await findGithubBranch(connection(), repository, "main")).toEqual({
      name: "main",
      commitSha: "sha-main",
      webUrl: "https://github.com/acme/widgets/tree/main",
    })
  })

  it("404 なら undefined", async () => {
    getBranch.mockRejectedValueOnce(httpError(404))
    expect(
      await findGithubBranch(connection(), repository, "nope"),
    ).toBeUndefined()
  })
})

describe("createGithubBranch", () => {
  it("元ブランチの最新コミットから refs/heads を作る", async () => {
    getBranch.mockResolvedValueOnce(mainBranch())
    createRef.mockResolvedValueOnce({ data: { object: { sha: "sha-main" } } })

    const created = await createGithubBranch(
      connection(),
      repository,
      "release/x",
      "main",
    )

    expect(createRef).toHaveBeenCalledWith({
      owner: "acme",
      repo: "widgets",
      ref: "refs/heads/release/x",
      sha: "sha-main",
    })
    expect(created).toEqual({
      name: "release/x",
      commitSha: "sha-main",
      webUrl: "https://github.com/acme/widgets/tree/release/x",
    })
  })

  it("元ブランチが無ければ作成を呼ばない", async () => {
    getBranch.mockRejectedValueOnce(httpError(404))

    await expect(
      createGithubBranch(connection(), repository, "release/x", "develop"),
    ).rejects.toThrow("元ブランチがありません: develop")
    expect(createRef).not.toHaveBeenCalled()
  })

  it("同名のブランチがあれば理由を日本語にする", async () => {
    getBranch.mockResolvedValueOnce(mainBranch())
    createRef.mockRejectedValueOnce(httpError(422, "Reference already exists"))

    await expect(
      createGithubBranch(connection(), repository, "release/x", "main"),
    ).rejects.toThrow("同名のブランチが既にあります: release/x")
  })

  it("権限が無ければ理由を日本語にする", async () => {
    getBranch.mockResolvedValueOnce(mainBranch())
    createRef.mockRejectedValueOnce(httpError(403))

    await expect(
      createGithubBranch(connection(), repository, "release/x", "main"),
    ).rejects.toThrow("ブランチを作成する権限がありません")
  })
})
