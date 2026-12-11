import { beforeEach, describe, expect, it, vi } from "vitest"
import type { RepositoryRef, Tag } from "../domain/types"
import type { Connection } from "../platform/adapter"
import {
  createGithubTag,
  createGithubTags,
  hasGithubCommitsSince,
  listGithubTags,
} from "./tags"

const { listTags, get, compareCommits, getBranch, createRef } = vi.hoisted(
  () => ({
    listTags: vi.fn(),
    get: vi.fn(),
    compareCommits: vi.fn(),
    getBranch: vi.fn(),
    createRef: vi.fn(),
  }),
)

vi.mock("@octokit/rest", () => ({
  Octokit: class {
    rest = {
      repos: { listTags, get, compareCommits, getBranch },
      git: { createRef },
    }
  },
}))

function connection(): Connection {
  return {
    endpoint: { kind: "github", baseUrl: "https://api.github.com" },
    token: "gh-token",
  }
}

function repository(): RepositoryRef {
  return { namespace: "acme", name: "widgets" }
}

function tag(): Tag {
  return {
    name: "v1.0.0",
    commitSha: "sha-old",
    webUrl: "https://github.com/acme/widgets/tree/v1.0.0",
  }
}

// vi.fn() の呼び出し履歴はテスト間で自動的にはリセットされないため、呼び出し回数を見る
// アサーションのために毎回クリアする。
beforeEach(() => {
  vi.clearAllMocks()
  get.mockResolvedValue({
    data: { html_url: "https://github.com/acme/widgets" },
  })
})

describe("listGithubTags", () => {
  it("タグ一覧を name とコミット sha に変換する", async () => {
    listTags.mockResolvedValueOnce({
      data: [{ name: "v1.0.0", commit: { sha: "sha-old" } }],
    })

    const tags = await listGithubTags(connection(), repository())

    expect(tags).toEqual([
      {
        name: "v1.0.0",
        commitSha: "sha-old",
        webUrl: "https://github.com/acme/widgets/tree/v1.0.0",
      },
    ])
  })
})

describe("hasGithubCommitsSince", () => {
  it("対象ブランチが tag より進んでいれば true を返す", async () => {
    compareCommits.mockResolvedValueOnce({ data: { ahead_by: 3 } })

    const result = await hasGithubCommitsSince(
      connection(),
      repository(),
      tag(),
      "release/2026-07-02",
    )

    expect(result).toBe(true)
    // デフォルトブランチではなく、渡した対象ブランチと比較する。
    expect(compareCommits).toHaveBeenCalledWith(
      expect.objectContaining({
        base: "sha-old",
        head: "release/2026-07-02",
      }),
    )
    expect(get).not.toHaveBeenCalled()
  })

  it("差分が無ければ false を返す", async () => {
    compareCommits.mockResolvedValueOnce({ data: { ahead_by: 0 } })

    const result = await hasGithubCommitsSince(
      connection(),
      repository(),
      tag(),
      "release/2026-07-02",
    )

    expect(result).toBe(false)
  })
})

describe("createGithubTag", () => {
  it("対象ブランチの最新コミットに軽量タグを作る(message を渡さない)", async () => {
    getBranch.mockResolvedValueOnce({ data: { commit: { sha: "sha-new" } } })
    createRef.mockResolvedValueOnce({
      data: { object: { sha: "sha-new" } },
    })

    const created = await createGithubTag(
      connection(),
      repository(),
      "v1.1.0",
      "main",
    )

    expect(created).toEqual({
      name: "v1.1.0",
      commitSha: "sha-new",
      webUrl: "https://github.com/acme/widgets/tree/v1.1.0",
    })
    expect(createRef).toHaveBeenCalledWith({
      owner: "acme",
      repo: "widgets",
      ref: "refs/tags/v1.1.0",
      sha: "sha-new",
    })
    // 軽量タグしか作らないため、message は渡さない(呼び出しに含まれないことを確認する)。
    expect(createRef.mock.calls[0]?.[0]).not.toHaveProperty("message")
  })

  it("対象ブランチが無いリポジトリではタグ作成を実行しない", async () => {
    getBranch.mockRejectedValueOnce(
      Object.assign(new Error("Not Found"), { status: 404 }),
    )

    await expect(
      createGithubTag(connection(), repository(), "v1.1.0", "release/x"),
    ).rejects.toThrow("対象ブランチがありません")

    expect(createRef).not.toHaveBeenCalled()
  })

  it.each([
    [
      403,
      "Resource not accessible",
      "タグを作成する権限がありません(トークンの権限を確認してください)",
    ],
    [
      404,
      "Not Found",
      "タグを作成する権限がありません(トークンの権限を確認してください)",
    ],
    [422, "Reference already exists", "同名のタグが既にあります: v1.1.0"],
    [422, "Invalid sha", "タグを作成できません(Invalid sha)"],
  ])(
    "作成の失敗(%i %s)は日本語の理由にする",
    async (status, message, reason) => {
      getBranch.mockResolvedValueOnce({ data: { commit: { sha: "sha-new" } } })
      createRef.mockRejectedValueOnce(
        Object.assign(new Error(message), { status }),
      )

      await expect(
        createGithubTag(connection(), repository(), "v1.1.0", "main"),
      ).rejects.toThrow(new Error(reason))
    },
  )

  it("分類できない失敗は ConnectionError のまま投げる", async () => {
    getBranch.mockResolvedValueOnce({ data: { commit: { sha: "sha-new" } } })
    createRef.mockRejectedValueOnce(
      Object.assign(new Error("Unauthorized"), { status: 401 }),
    )

    await expect(
      createGithubTag(connection(), repository(), "v1.1.0", "main"),
    ).rejects.toMatchObject({ name: "ConnectionError", kind: "unauthorized" })
  })
})

describe("createGithubTags", () => {
  it("1つのリポジトリの失敗が他の行を落とさない", async () => {
    getBranch
      .mockRejectedValueOnce(
        Object.assign(new Error("Not Found"), { status: 404 }),
      )
      .mockResolvedValueOnce({ data: { commit: { sha: "sha-new" } } })
    createRef.mockResolvedValueOnce({
      data: { object: { sha: "sha-new" } },
    })

    const report = await createGithubTags(connection(), "main", [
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
    // 対象ブランチが無い行では createRef を呼んでいない(実行しない)ことを確認する。
    expect(createRef).toHaveBeenCalledTimes(1)
  })
})
