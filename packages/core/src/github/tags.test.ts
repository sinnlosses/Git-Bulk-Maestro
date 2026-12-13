import { beforeEach, describe, expect, it, vi } from "vitest"
import type { RepositoryRef } from "../domain/types"
import {
  createGithubTag,
  listGithubTags,
  listGithubTagsContaining,
} from "./tags"
import { githubConnection, githubRequestError } from "./testFixtures"

const { listTags, get, getBranch, createRef, getCommit } = vi.hoisted(() => ({
  listTags: vi.fn(),
  get: vi.fn(),
  getBranch: vi.fn(),
  createRef: vi.fn(),
  getCommit: vi.fn(),
}))

vi.mock("@octokit/rest", () => ({
  Octokit: class {
    rest = {
      repos: { listTags, get, getBranch },
      git: { createRef, getCommit },
    }
  },
}))

function repository(): RepositoryRef {
  return { namespace: "acme", name: "widgets" }
}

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

    const tags = await listGithubTags(githubConnection(), repository())

    expect(tags).toEqual([
      {
        name: "v1.0.0",
        commitSha: "sha-old",
        webUrl: "https://github.com/acme/widgets/tree/v1.0.0",
      },
    ])
  })
})

describe("listGithubTagsContaining", () => {
  it("大文字と小文字を区別して名前で絞り、一致したタグのコミットの committer.date を日時にする", async () => {
    listTags.mockResolvedValueOnce({
      data: [
        { name: "build-1", commit: { sha: "sha-1" } },
        { name: "Build-2", commit: { sha: "sha-2" } },
        { name: "build-3", commit: { sha: "sha-3" } },
      ],
    })
    getCommit.mockImplementation(({ commit_sha }) =>
      Promise.resolve({
        data: { committer: { date: `${commit_sha}-date` } },
      }),
    )

    const tags = await listGithubTagsContaining(
      githubConnection(),
      repository(),
      "build",
    )

    expect(tags).toEqual([
      {
        name: "build-1",
        commitSha: "sha-1",
        webUrl: "https://github.com/acme/widgets/tree/build-1",
        committedAt: "sha-1-date",
      },
      {
        name: "build-3",
        commitSha: "sha-3",
        webUrl: "https://github.com/acme/widgets/tree/build-3",
        committedAt: "sha-3-date",
      },
    ])
    expect(getCommit).toHaveBeenCalledTimes(2)
  })
})

describe("createGithubTag", () => {
  it.each([
    [
      404,
      "Not Found",
      "タグを作成する権限がありません(トークンの権限を確認してください)",
    ],
    [422, "Invalid sha", "タグを作成できません(Invalid sha)"],
  ])(
    "作成の失敗(%i %s)は日本語の理由にする",
    async (status, message, reason) => {
      getBranch.mockResolvedValueOnce({ data: { commit: { sha: "sha-new" } } })
      createRef.mockRejectedValueOnce(githubRequestError(status, message))

      await expect(
        createGithubTag(githubConnection(), repository(), "v1.1.0", "main"),
      ).rejects.toThrow(new Error(reason))
    },
  )

  it("分類できない失敗は ConnectionError のまま投げる", async () => {
    getBranch.mockResolvedValueOnce({ data: { commit: { sha: "sha-new" } } })
    createRef.mockRejectedValueOnce(githubRequestError(401, "Unauthorized"))

    await expect(
      createGithubTag(githubConnection(), repository(), "v1.1.0", "main"),
    ).rejects.toMatchObject({ name: "ConnectionError", kind: "unauthorized" })
  })
})
