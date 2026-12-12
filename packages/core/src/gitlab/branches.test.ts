import { beforeEach, describe, expect, it, vi } from "vitest"
import type { RepositoryRef } from "../domain/types"
import { createGitlabBranch, findGitlabBranch } from "./branches"
import { gitlabConnection } from "./testFixtures"

const { show, create } = vi.hoisted(() => ({
  show: vi.fn(),
  create: vi.fn(),
}))

vi.mock("@gitbeaker/rest", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@gitbeaker/rest")>()),
  Gitlab: class {
    Branches = { show, create }
  },
}))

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
    expect(
      await findGitlabBranch(gitlabConnection(), repository, "main"),
    ).toEqual({
      name: "main",
      commitSha: "sha-main",
      webUrl: "https://gitlab.example.com/acme/widgets/-/tree/main",
    })
    expect(show).toHaveBeenCalledWith("acme/widgets", "main")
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
      gitlabConnection(),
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
})
