import { describe, expect, it, vi } from "vitest"
import type { Namespace } from "../domain/types"
import { listGitlabRepositories } from "./repositories"
import { gitlabConnection } from "./testFixtures"

const { allProjects, all } = vi.hoisted(() => ({
  allProjects: vi.fn(),
  all: vi.fn(),
}))

vi.mock("@gitbeaker/rest", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@gitbeaker/rest")>()),
  Gitlab: class {
    Groups = { allProjects }
    MergeRequests = { all }
  },
}))

function group(): Namespace {
  return { kind: "organization", path: "acme", label: "Acme" }
}

describe("listGitlabRepositories", () => {
  it("下書きのMerge Requestは件数に入らない", async () => {
    allProjects.mockResolvedValueOnce([
      {
        path: "widgets",
        default_branch: "main",
        web_url: "https://gitlab.example.com/acme/widgets",
      },
    ])
    all.mockResolvedValueOnce([
      { draft: true, work_in_progress: false },
      { draft: false, work_in_progress: true },
      { draft: false, work_in_progress: false },
    ])

    const report = await listGitlabRepositories(gitlabConnection(), group())

    expect(report.outcomes).toEqual([
      {
        status: "fulfilled",
        repository: { namespace: "acme", name: "widgets" },
        value: {
          repository: { namespace: "acme", name: "widgets" },
          defaultBranch: "main",
          webUrl: "https://gitlab.example.com/acme/widgets",
          openChangeRequestCount: 1,
        },
      },
    ])
  })

  it("1つのリポジトリの問い合わせが失敗しても、残りのリポジトリの結果は返る", async () => {
    allProjects.mockResolvedValueOnce([
      { path: "widgets", default_branch: "main" },
      { path: "gadgets", default_branch: "main" },
    ])
    all.mockRejectedValueOnce(new Error("Forbidden"))
    all.mockResolvedValueOnce([])

    const report = await listGitlabRepositories(gitlabConnection(), group())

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
