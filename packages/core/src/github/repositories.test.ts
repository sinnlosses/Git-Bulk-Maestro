import { describe, expect, it, vi } from "vitest"
import type { Namespace } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { listGithubRepositories } from "./repositories"

const { listForOrg, listForAuthenticatedUser, list } = vi.hoisted(() => ({
  listForOrg: vi.fn(),
  listForAuthenticatedUser: vi.fn(),
  list: vi.fn(),
}))

vi.mock("@octokit/rest", () => ({
  Octokit: class {
    rest = {
      repos: {
        listForOrg,
        listForAuthenticatedUser,
      },
      pulls: {
        list,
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

function organization(): Namespace {
  return { kind: "organization", path: "acme", label: "acme" }
}

function user(): Namespace {
  return { kind: "user", path: "octocat", label: "The Octocat" }
}

describe("listGithubRepositories", () => {
  it("下書きのPull Requestは件数に入らない", async () => {
    listForOrg.mockResolvedValueOnce({
      data: [
        {
          name: "widgets",
          default_branch: "main",
          html_url: "https://github.com/acme/widgets",
        },
      ],
    })
    list.mockResolvedValueOnce({
      data: [{ draft: true }, { draft: false }, {}],
    })

    const report = await listGithubRepositories(connection(), organization())

    expect(report.outcomes).toEqual([
      {
        status: "fulfilled",
        repository: { namespace: "acme", name: "widgets" },
        value: {
          repository: { namespace: "acme", name: "widgets" },
          defaultBranch: "main",
          webUrl: "https://github.com/acme/widgets",
          openChangeRequestCount: 2,
        },
      },
    ])
  })

  it("デフォルトブランチが返る", async () => {
    listForOrg.mockResolvedValueOnce({
      data: [{ name: "widgets", default_branch: "develop" }],
    })
    list.mockResolvedValueOnce({ data: [] })

    const report = await listGithubRepositories(connection(), organization())

    expect(report.outcomes[0]).toMatchObject({
      status: "fulfilled",
      value: { defaultBranch: "develop" },
    })
  })

  it("1つのリポジトリの問い合わせが失敗しても、残りのリポジトリの結果は返る", async () => {
    listForOrg.mockResolvedValueOnce({
      data: [
        { name: "widgets", default_branch: "main" },
        { name: "gadgets", default_branch: "main" },
      ],
    })
    list.mockRejectedValueOnce(
      Object.assign(new Error("Forbidden"), { status: 403 }),
    )
    list.mockResolvedValueOnce({ data: [] })

    const report = await listGithubRepositories(connection(), organization())

    expect(report.succeeded).toBe(1)
    expect(report.failed).toBe(1)
    expect(report.outcomes[0]).toMatchObject({
      status: "rejected",
      repository: { namespace: "acme", name: "widgets" },
    })
    expect(report.outcomes[1]).toMatchObject({
      status: "fulfilled",
      repository: { namespace: "acme", name: "gadgets" },
    })
  })

  it("自分のユーザーNamespaceは所有リポジトリのみを問い合わせる", async () => {
    listForAuthenticatedUser.mockResolvedValueOnce({ data: [] })

    await listGithubRepositories(connection(), user())

    expect(listForAuthenticatedUser).toHaveBeenCalledWith(
      expect.objectContaining({ type: "owner" }),
    )
  })
})
