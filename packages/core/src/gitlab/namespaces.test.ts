import { describe, expect, it, vi } from "vitest"
import { listGitlabNamespaces } from "./namespaces"
import { gitlabConnection } from "./testFixtures"

const { all } = vi.hoisted(() => ({
  all: vi.fn(),
}))

vi.mock("@gitbeaker/rest", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@gitbeaker/rest")>()),
  Gitlab: class {
    Namespaces = { all }
  },
}))

describe("listGitlabNamespaces", () => {
  it("所属グループと個人namespaceが返る", async () => {
    all.mockResolvedValueOnce([
      { kind: "group", full_path: "acme", name: "Acme" },
      { kind: "group", full_path: "acme/platform", name: "Platform" },
      { kind: "user", full_path: "octocat", name: "octocat" },
    ])

    const namespaces = await listGitlabNamespaces(gitlabConnection())

    expect(namespaces).toEqual([
      { kind: "organization", path: "acme", label: "Acme" },
      { kind: "organization", path: "acme/platform", label: "Platform" },
      { kind: "user", path: "octocat", label: "octocat" },
    ])
  })

  it("サブグループの再帰取得を要求していない", async () => {
    all.mockResolvedValueOnce([])

    await listGitlabNamespaces(gitlabConnection())

    // 再帰取得や子グループ展開を有効にするオプションを一切渡していないことを確かめる。
    expect(all).toHaveBeenLastCalledWith()
  })

  it("未知のkindのnamespaceは読み飛ばす", async () => {
    all.mockResolvedValueOnce([
      { kind: "project", full_path: "unknown", name: "unknown" },
    ])

    const namespaces = await listGitlabNamespaces(gitlabConnection())

    expect(namespaces).toEqual([])
  })
})
