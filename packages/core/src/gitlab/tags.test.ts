import { beforeEach, describe, expect, it, vi } from "vitest"
import type { RepositoryRef } from "../domain/types"
import {
  createGitlabTag,
  listGitlabTags,
  listGitlabTagsContaining,
} from "./tags"
import { gitlabConnection, gitlabRequestError } from "./testFixtures"

const { all, show, branchesShow, create } = vi.hoisted(() => ({
  all: vi.fn(),
  show: vi.fn(),
  branchesShow: vi.fn(),
  create: vi.fn(),
}))

vi.mock("@gitbeaker/rest", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@gitbeaker/rest")>()),
  Gitlab: class {
    Tags = { all, create }
    Projects = { show }
    Branches = { show: branchesShow }
  },
}))

function repository(): RepositoryRef {
  return { namespace: "acme", name: "widgets" }
}

// vi.fn() の呼び出し履歴はテスト間で自動的にはリセットされないため、呼び出しの引数を見る
// アサーションのために毎回クリアする。
beforeEach(() => {
  vi.clearAllMocks()
  show.mockResolvedValue({ web_url: "https://gitlab.example.com/acme/widgets" })
})

describe("listGitlabTags", () => {
  it("タグ一覧を name とコミット sha に変換する", async () => {
    all.mockResolvedValueOnce([{ name: "v1.0.0", commit: { id: "sha-old" } }])

    const tags = await listGitlabTags(gitlabConnection(), repository())

    expect(tags).toEqual([
      {
        name: "v1.0.0",
        commitSha: "sha-old",
        webUrl: "https://gitlab.example.com/acme/widgets/-/tree/v1.0.0",
      },
    ])
  })
})

describe("listGitlabTagsContaining", () => {
  it("大文字と小文字を区別して名前で絞り、committed_date を、無ければ created_at を日時にする", async () => {
    all.mockResolvedValueOnce([
      {
        name: "build-1",
        commit: {
          id: "sha-1",
          committed_date: "2026-06-01T00:00:00Z",
          created_at: "2026-05-01T00:00:00Z",
        },
      },
      { name: "Build-2", commit: { id: "sha-2", created_at: "x" } },
      {
        name: "build-3",
        commit: { id: "sha-3", created_at: "2026-05-15T00:00:00Z" },
      },
    ])

    const tags = await listGitlabTagsContaining(
      gitlabConnection(),
      repository(),
      "build",
    )

    expect(tags).toEqual([
      {
        name: "build-1",
        commitSha: "sha-1",
        webUrl: "https://gitlab.example.com/acme/widgets/-/tree/build-1",
        committedAt: "2026-06-01T00:00:00Z",
      },
      {
        name: "build-3",
        commitSha: "sha-3",
        webUrl: "https://gitlab.example.com/acme/widgets/-/tree/build-3",
        committedAt: "2026-05-15T00:00:00Z",
      },
    ])
    expect(all).toHaveBeenCalledTimes(1)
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
      gitlabConnection(),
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

  it.each([[400, "Invalid ref", "タグを作成できません(Invalid ref)"]])(
    "作成の失敗(%i %s)は日本語の理由にする",
    async (status, message, reason) => {
      branchesShow.mockResolvedValueOnce({ name: "main" })
      create.mockRejectedValueOnce(gitlabRequestError(status, message))

      await expect(
        createGitlabTag(gitlabConnection(), repository(), "v1.1.0", "main"),
      ).rejects.toThrow(new Error(reason))
    },
  )

  it("分類できない失敗は ConnectionError のまま投げる", async () => {
    branchesShow.mockResolvedValueOnce({ name: "main" })
    create.mockRejectedValueOnce(gitlabRequestError(401, "Unauthorized"))

    await expect(
      createGitlabTag(gitlabConnection(), repository(), "v1.1.0", "main"),
    ).rejects.toMatchObject({ name: "ConnectionError", kind: "unauthorized" })
  })
})
