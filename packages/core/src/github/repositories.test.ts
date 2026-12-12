import { describe, expect, it, vi } from "vitest"
import type { Namespace } from "../domain/types"
import { listGithubRepositories } from "./repositories"
import { githubConnection, githubRequestError } from "./testFixtures"

const { listForOrg, list } = vi.hoisted(() => ({
  listForOrg: vi.fn(),
  list: vi.fn(),
}))

vi.mock("@octokit/rest", () => ({
  Octokit: class {
    rest = {
      repos: {
        listForOrg,
      },
      pulls: {
        list,
      },
    }
  },
}))

function organization(): Namespace {
  return { kind: "organization", path: "acme", label: "acme" }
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

    const report = await listGithubRepositories(
      githubConnection(),
      organization(),
    )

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

  it("1つのリポジトリの問い合わせが失敗しても、残りのリポジトリの結果は返る", async () => {
    listForOrg.mockResolvedValueOnce({
      data: [
        { name: "widgets", default_branch: "main" },
        { name: "gadgets", default_branch: "main" },
      ],
    })
    list.mockRejectedValueOnce(githubRequestError(403, "Forbidden"))
    list.mockResolvedValueOnce({ data: [] })

    const report = await listGithubRepositories(
      githubConnection(),
      organization(),
    )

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
})
