import { GitbeakerRequestError } from "@gitbeaker/rest"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { RepositoryRef, Tag } from "../domain/types"
import type { Connection } from "../platform/adapter"
import {
  createGitlabTag,
  createGitlabTags,
  hasGitlabCommitsSince,
  listGitlabTags,
} from "./tags"

const { all, show, compare, branchesShow, create } = vi.hoisted(() => ({
  all: vi.fn(),
  show: vi.fn(),
  compare: vi.fn(),
  branchesShow: vi.fn(),
  create: vi.fn(),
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

  class Gitlab {
    Tags = { all, create }
    Projects = { show }
    Repositories = { compare }
    Branches = { show: branchesShow }
  }

  return { Gitlab, GitbeakerRequestError }
})

function connection(): Connection {
  return {
    endpoint: { kind: "gitlab", baseUrl: "https://gitlab.example.com" },
    token: "gl-token",
  }
}

function repository(): RepositoryRef {
  return { namespace: "acme", name: "widgets" }
}

function tag(): Tag {
  return {
    name: "v1.0.0",
    commitSha: "sha-old",
    webUrl: "https://gitlab.example.com/acme/widgets/-/tree/v1.0.0",
  }
}

// vi.fn() の呼び出し履歴はテスト間で自動的にはリセットされないため、呼び出し回数を見る
// アサーションのために毎回クリアする。
beforeEach(() => {
  vi.clearAllMocks()
  show.mockResolvedValue({ web_url: "https://gitlab.example.com/acme/widgets" })
})

describe("listGitlabTags", () => {
  it("タグ一覧を name とコミット sha に変換する", async () => {
    all.mockResolvedValueOnce([{ name: "v1.0.0", commit: { id: "sha-old" } }])

    const tags = await listGitlabTags(connection(), repository())

    expect(tags).toEqual([
      {
        name: "v1.0.0",
        commitSha: "sha-old",
        webUrl: "https://gitlab.example.com/acme/widgets/-/tree/v1.0.0",
      },
    ])
  })
})

describe("hasGitlabCommitsSince", () => {
  it("対象ブランチに新しいコミットがあれば true を返す", async () => {
    compare.mockResolvedValueOnce({ commits: [{ id: "sha-new" }] })

    const result = await hasGitlabCommitsSince(
      connection(),
      repository(),
      tag(),
      "release/2026-07-02",
    )

    expect(result).toBe(true)
    // デフォルトブランチではなく、渡した対象ブランチと比較する。
    expect(compare).toHaveBeenCalledWith(
      "acme/widgets",
      "sha-old",
      "release/2026-07-02",
    )
    expect(show).not.toHaveBeenCalled()
  })

  it("差分が無ければ false を返す", async () => {
    compare.mockResolvedValueOnce({ commits: [] })

    const result = await hasGitlabCommitsSince(
      connection(),
      repository(),
      tag(),
      "release/2026-07-02",
    )

    expect(result).toBe(false)
  })
})

describe("createGitlabTag", () => {
  it("対象ブランチの最新コミットに軽量タグを作る(message を渡さない)", async () => {
    branchesShow.mockResolvedValueOnce({ name: "main" })
    create.mockResolvedValueOnce({
      name: "v1.1.0",
      commit: { id: "sha-new" },
    })

    const created = await createGitlabTag(
      connection(),
      repository(),
      "v1.1.0",
      "main",
    )

    expect(created).toEqual({
      name: "v1.1.0",
      commitSha: "sha-new",
      webUrl: "https://gitlab.example.com/acme/widgets/-/tree/v1.1.0",
    })
    // 軽量タグしか作らないため、Tags.create() は projectId・タグ名・ref の3引数だけで呼ぶ
    // (第4引数の options.message を渡さない)。
    expect(create).toHaveBeenCalledWith("acme/widgets", "v1.1.0", "main")
  })

  it("対象ブランチが無いリポジトリではタグ作成を実行しない", async () => {
    branchesShow.mockRejectedValueOnce(
      new GitbeakerRequestError("Not Found", {
        cause: {
          description: "Not Found",
          request: {},
          response: { status: 404 },
        },
      }),
    )

    await expect(
      createGitlabTag(connection(), repository(), "v1.1.0", "release/x"),
    ).rejects.toThrow("対象ブランチがありません")

    expect(create).not.toHaveBeenCalled()
  })

  const requestError = (message: string, status: number) =>
    new GitbeakerRequestError(message, {
      cause: { description: message, request: {}, response: { status } },
    })

  it.each([
    [
      403,
      "403 Forbidden",
      "タグを作成する権限がありません(トークンの権限を確認してください)",
    ],
    [400, "Tag v1.1.0 already exists", "同名のタグが既にあります: v1.1.0"],
    [400, "Invalid ref", "タグを作成できません(Invalid ref)"],
  ])(
    "作成の失敗(%i %s)は日本語の理由にする",
    async (status, message, reason) => {
      branchesShow.mockResolvedValueOnce({ name: "main" })
      create.mockRejectedValueOnce(requestError(message, status))

      await expect(
        createGitlabTag(connection(), repository(), "v1.1.0", "main"),
      ).rejects.toThrow(new Error(reason))
    },
  )

  it("分類できない失敗は ConnectionError のまま投げる", async () => {
    branchesShow.mockResolvedValueOnce({ name: "main" })
    create.mockRejectedValueOnce(requestError("Unauthorized", 401))

    await expect(
      createGitlabTag(connection(), repository(), "v1.1.0", "main"),
    ).rejects.toMatchObject({ name: "ConnectionError", kind: "unauthorized" })
  })
})

describe("createGitlabTags", () => {
  it("1つのリポジトリの失敗が他の行を落とさない", async () => {
    branchesShow
      .mockRejectedValueOnce(
        new GitbeakerRequestError("Not Found", {
          cause: {
            description: "Not Found",
            request: {},
            response: { status: 404 },
          },
        }),
      )
      .mockResolvedValueOnce({ name: "main" })
    create.mockResolvedValueOnce({
      name: "v1.0.1",
      commit: { id: "sha-new" },
    })

    const report = await createGitlabTags(connection(), "main", [
      { repository: { namespace: "acme", name: "no-branch" }, name: "v1.0.1" },
      { repository: { namespace: "acme", name: "widgets" }, name: "v1.0.1" },
    ])

    expect(report.succeeded).toBe(1)
    expect(report.failed).toBe(1)
    expect(report.outcomes[0]).toMatchObject({
      status: "rejected",
      repository: { name: "no-branch" },
    })
    expect(report.outcomes[1]).toMatchObject({
      status: "fulfilled",
      repository: { name: "widgets" },
      value: { name: "v1.0.1", commitSha: "sha-new" },
    })
    // 対象ブランチが無い行では Tags.create を呼んでいない(実行しない)ことを確認する。
    expect(create).toHaveBeenCalledTimes(1)
  })
})
