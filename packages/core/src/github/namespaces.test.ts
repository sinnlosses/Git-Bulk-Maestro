import { describe, expect, it, vi } from "vitest"
import { listGithubNamespaces } from "./namespaces"
import { githubConnection } from "./testFixtures"

const { getAuthenticated, listForAuthenticatedUser } = vi.hoisted(() => ({
  getAuthenticated: vi.fn(),
  listForAuthenticatedUser: vi.fn(),
}))

vi.mock("@octokit/rest", () => ({
  Octokit: class {
    rest = {
      users: {
        getAuthenticated,
      },
      orgs: {
        listForAuthenticatedUser,
      },
    }
  },
}))

describe("listGithubNamespaces", () => {
  it("表示名が無いユーザーはloginをlabelにする", async () => {
    getAuthenticated.mockResolvedValueOnce({
      data: { login: "octocat", name: null },
    })
    listForAuthenticatedUser.mockResolvedValueOnce({ data: [] })

    const namespaces = await listGithubNamespaces(githubConnection())

    expect(namespaces).toEqual([
      { kind: "user", path: "octocat", label: "octocat" },
    ])
  })
})
