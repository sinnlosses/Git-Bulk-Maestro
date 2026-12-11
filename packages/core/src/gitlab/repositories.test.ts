import { describe, expect, it, vi } from "vitest"
import type { Namespace } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { listGitlabRepositories } from "./repositories"

const { allProjects, allUserProjects, all } = vi.hoisted(() => ({
  allProjects: vi.fn(),
  allUserProjects: vi.fn(),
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
    Groups = { allProjects }
    Users = { allProjects: allUserProjects }
    MergeRequests = { all }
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

function group(): Namespace {
  return { kind: "organization", path: "acme", label: "Acme" }
}

function user(): Namespace {
  return { kind: "user", path: "octocat", label: "octocat" }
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

    const report = await listGitlabRepositories(connection(), group())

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

  it("デフォルトブランチが返る", async () => {
    allProjects.mockResolvedValueOnce([
      { path: "widgets", default_branch: "develop" },
    ])
    all.mockResolvedValueOnce([])

    const report = await listGitlabRepositories(connection(), group())

    expect(report.outcomes[0]).toMatchObject({
      status: "fulfilled",
      value: { defaultBranch: "develop" },
    })
  })

  it("1つのリポジトリの問い合わせが失敗しても、残りのリポジトリの結果は返る", async () => {
    allProjects.mockResolvedValueOnce([
      { path: "widgets", default_branch: "main" },
      { path: "gadgets", default_branch: "main" },
    ])
    all.mockRejectedValueOnce(new Error("Forbidden"))
    all.mockResolvedValueOnce([])

    const report = await listGitlabRepositories(connection(), group())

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

  it("自分のユーザーNamespaceはUsers.allProjectsを使う", async () => {
    allUserProjects.mockResolvedValueOnce([])

    await listGitlabRepositories(connection(), user())

    expect(allUserProjects).toHaveBeenCalledWith("octocat", expect.anything())
  })
})
