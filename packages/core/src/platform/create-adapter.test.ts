import { describe, expect, it, vi } from "vitest"
import type { Connection } from "./adapter"
import { createPlatformAdapter } from "./create-adapter"

const {
  getAuthenticated,
  listForAuthenticatedUser,
  listForOrg,
  pullsList,
  showCurrentUser,
  showToken,
  namespacesAll,
  groupsAllProjects,
  usersAllProjects,
  mergeRequestsAll,
} = vi.hoisted(() => ({
  getAuthenticated: vi.fn(),
  listForAuthenticatedUser: vi.fn(),
  listForOrg: vi.fn(),
  pullsList: vi.fn(),
  showCurrentUser: vi.fn(),
  showToken: vi.fn(),
  namespacesAll: vi.fn(),
  groupsAllProjects: vi.fn(),
  usersAllProjects: vi.fn(),
  mergeRequestsAll: vi.fn(),
}))

vi.mock("@octokit/rest", () => ({
  Octokit: class {
    rest = {
      users: { getAuthenticated },
      orgs: { listForAuthenticatedUser },
      repos: { listForOrg, listForAuthenticatedUser },
      pulls: { list: pullsList },
    }
  },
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
    Users = { showCurrentUser, allProjects: usersAllProjects }
    PersonalAccessTokens = { show: showToken }
    Namespaces = { all: namespacesAll }
    Groups = { allProjects: groupsAllProjects }
    MergeRequests = { all: mergeRequestsAll }
  }

  return {
    Gitlab,
    GitbeakerRequestError,
    GitbeakerTimeoutError,
    GitbeakerRetryError,
  }
})

function githubConnection(): Connection {
  return {
    endpoint: { kind: "github", baseUrl: "https://api.github.com" },
    token: "gh-token",
  }
}

function gitlabConnection(): Connection {
  return {
    endpoint: { kind: "gitlab", baseUrl: "https://gitlab.example.com" },
    token: "gl-token",
  }
}

describe("createPlatformAdapter", () => {
  it("githubの接続ではGitHubの実装が選ばれる", async () => {
    getAuthenticated.mockResolvedValue({
      data: { login: "octocat" },
      headers: {},
    })
    listForAuthenticatedUser.mockResolvedValue({ data: [] })
    listForOrg.mockResolvedValue({ data: [] })

    const adapter = createPlatformAdapter(githubConnection())
    await adapter.verifyConnection()
    await adapter.listNamespaces()
    await adapter.listRepositories({
      kind: "organization",
      path: "acme",
      label: "Acme",
    })

    expect(getAuthenticated).toHaveBeenCalled()
    expect(listForOrg).toHaveBeenCalledWith(
      expect.objectContaining({ org: "acme" }),
    )
  })

  it("gitlabの接続ではGitLabの実装が選ばれる", async () => {
    showCurrentUser.mockResolvedValue({ username: "octocat" })
    showToken.mockResolvedValue({ scopes: undefined, expires_at: undefined })
    namespacesAll.mockResolvedValue([])
    groupsAllProjects.mockResolvedValue([])

    const adapter = createPlatformAdapter(gitlabConnection())
    await adapter.verifyConnection()
    await adapter.listNamespaces()
    await adapter.listRepositories({
      kind: "organization",
      path: "acme",
      label: "Acme",
    })

    expect(showCurrentUser).toHaveBeenCalled()
    expect(groupsAllProjects).toHaveBeenCalledWith("acme", expect.anything())
  })
})
