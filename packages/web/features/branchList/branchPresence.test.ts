import { describe, expect, it } from "vitest"
import { type BranchListEntry, summarizeBranchPresence } from "./branchPresence"

function loaded(
  path: string,
  names: string[],
  truncated = false,
): BranchListEntry {
  return {
    path,
    state: {
      status: "loaded",
      list: {
        refs: names.map((name) => ({
          name,
          commitSha: "abc",
          webUrl: undefined,
        })),
        truncated,
      },
    },
  }
}

describe("summarizeBranchPresence", () => {
  it("全件にある名前は missing が空で、一部にだけある名前は無いリポジトリを持つ", () => {
    const result = summarizeBranchPresence([
      loaded("a/one", ["main", "dev"]),
      loaded("a/two", ["main"]),
    ])
    expect(result.loadedCount).toBe(2)
    expect(result.rows).toEqual([
      { name: "main", presentCount: 2, missing: [] },
      { name: "dev", presentCount: 1, missing: ["a/two"] },
    ])
  })

  it("失敗したリポジトリは分母から外れ、理由つきで failed に入る", () => {
    const result = summarizeBranchPresence([
      loaded("a/one", ["main"]),
      { path: "a/two", state: { status: "failed", reason: "403" } },
    ])
    expect(result.loadedCount).toBe(1)
    expect(result.totalCount).toBe(2)
    expect(result.failed).toEqual([{ path: "a/two", reason: "403" }])
    expect(result.rows).toEqual([
      { name: "main", presentCount: 1, missing: [] },
    ])
  })

  it("上限に達したリポジトリは truncated に入る", () => {
    const result = summarizeBranchPresence([
      loaded("a/one", ["main"], true),
      loaded("a/two", ["main"]),
    ])
    expect(result.truncated).toEqual(["a/one"])
  })

  it("空の入力は空の結果になる", () => {
    expect(summarizeBranchPresence([])).toEqual({
      rows: [],
      loadedCount: 0,
      totalCount: 0,
      failed: [],
      truncated: [],
    })
  })

  it("取得中は分母に入れず、行にも出さない", () => {
    const result = summarizeBranchPresence([
      loaded("a/one", ["main"]),
      { path: "a/two", state: { status: "loading" } },
    ])
    expect(result.loadedCount).toBe(1)
    expect(result.totalCount).toBe(2)
    expect(result.rows[0]?.missing).toEqual([])
  })

  it("ある件数の降順、同数は名前の昇順に並ぶ", () => {
    const result = summarizeBranchPresence([
      loaded("a/one", ["main", "zeta", "alpha", "solo"]),
      loaded("a/two", ["main", "zeta", "alpha"]),
      loaded("a/three", ["main"]),
    ])
    expect(result.rows.map((row) => row.name)).toEqual([
      "main",
      "alpha",
      "zeta",
      "solo",
    ])
  })

  it("取得済みのブランチ名が1行ずつ残る", () => {
    const result = summarizeBranchPresence([
      loaded("a/one", ["a", "b", "c"]),
      loaded("a/two", ["c", "d"]),
    ])
    expect(new Set(result.rows.map((row) => row.name))).toEqual(
      new Set(["a", "b", "c", "d"]),
    )
    expect(result.rows).toHaveLength(4)
  })
})
