import { describe, expect, it, vi } from "vitest"
import type { Connection } from "../platform/adapter"
import { ConnectionError } from "../platform/errors"
import { listGithubNamespaces } from "./namespaces"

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

function connection(): Connection {
  return {
    endpoint: { kind: "github", baseUrl: "https://api.github.com" },
    token: "gh-token",
  }
}

describe("listGithubNamespaces", () => {
  it("自分のユーザーが先頭、続けて所属Organizationが並ぶ", async () => {
    getAuthenticated.mockResolvedValueOnce({
      data: { login: "octocat", name: "The Octocat" },
    })
    listForAuthenticatedUser.mockResolvedValueOnce({
      data: [{ login: "acme" }, { login: "widgets" }],
    })

    const namespaces = await listGithubNamespaces(connection())

    expect(namespaces).toEqual([
      { kind: "user", path: "octocat", label: "The Octocat" },
      { kind: "organization", path: "acme", label: "acme" },
      { kind: "organization", path: "widgets", label: "widgets" },
    ])
  })

  it("Organizationはkindがorganizationで返る", async () => {
    getAuthenticated.mockResolvedValueOnce({
      data: { login: "octocat", name: null },
    })
    listForAuthenticatedUser.mockResolvedValueOnce({
      data: [{ login: "acme" }],
    })

    const namespaces = await listGithubNamespaces(connection())
    const organization = namespaces.find(
      (namespace) => namespace.path === "acme",
    )

    expect(organization?.kind).toBe("organization")
  })

  it("表示名が無いユーザーはloginをlabelにする", async () => {
    getAuthenticated.mockResolvedValueOnce({
      data: { login: "octocat", name: null },
    })
    listForAuthenticatedUser.mockResolvedValueOnce({ data: [] })

    const namespaces = await listGithubNamespaces(connection())

    expect(namespaces).toEqual([
      { kind: "user", path: "octocat", label: "octocat" },
    ])
  })

  it("401を返すとConnectionErrorのkindがunauthorizedになる", async () => {
    const error = Object.assign(new Error("Bad credentials"), { status: 401 })
    getAuthenticated.mockRejectedValueOnce(error)
    listForAuthenticatedUser.mockResolvedValueOnce({ data: [] })

    const promise = listGithubNamespaces(connection())

    await expect(promise).rejects.toBeInstanceOf(ConnectionError)
    await expect(promise).rejects.toMatchObject({ kind: "unauthorized" })
  })
})
