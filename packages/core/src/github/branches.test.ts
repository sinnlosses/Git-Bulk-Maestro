import { beforeEach, describe, expect, it, vi } from "vitest"
import type { RepositoryRef } from "../domain/types"
import { createGithubBranch, findGithubBranch } from "./branches"
import { githubConnection } from "./testFixtures"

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
    expect(
      await findGithubBranch(githubConnection(), repository, "main"),
    ).toEqual({
      name: "main",
      commitSha: "sha-main",
      webUrl: "https://github.com/acme/widgets/tree/main",
    })
  })
})

describe("createGithubBranch", () => {
  it("元ブランチの最新コミットから refs/heads を作る", async () => {
    getBranch.mockResolvedValueOnce(mainBranch())
    createRef.mockResolvedValueOnce({ data: { object: { sha: "sha-main" } } })

    const created = await createGithubBranch(
      githubConnection(),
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
})
