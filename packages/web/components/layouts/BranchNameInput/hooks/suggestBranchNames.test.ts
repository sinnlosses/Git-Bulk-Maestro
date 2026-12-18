import { describe, expect, it } from "vitest"
import type { BranchPresence } from "../../../../features/branchList"
import {
  BRANCH_SUGGESTION_LIMIT,
  suggestBranchNames,
} from "./suggestBranchNames"

function presence(
  names: string[],
  overrides: Partial<BranchPresence> = {},
): BranchPresence {
  return {
    rows: names.map((name, index) => ({
      name,
      presentCount: 2,
      missing: index === 0 ? [] : ["a/two"],
    })),
    loadedCount: 2,
    totalCount: 2,
    failed: [],
    truncated: [],
    ...overrides,
  }
}

describe("suggestBranchNames", () => {
  it("部分一致で、大文字と小文字を区別せず絞り、在りか一覧の並びを保つ", () => {
    const result = suggestBranchNames(
      presence(["main", "Release/1", "feature/release-x", "dev"]),
      " RELEASE ",
    )
    expect(result.items.map((item) => item.name)).toEqual([
      "Release/1",
      "feature/release-x",
    ])
  })

  it("すべてにある候補と一部にだけある候補を見分けられる", () => {
    const result = suggestBranchNames(presence(["main", "dev"]), "")
    expect(result.items.map((item) => item.inAll)).toEqual([true, false])
  })

  it("先頭50件までを返し、超えた件数を数える", () => {
    const names = Array.from({ length: 53 }, (_, i) => `b${i}`)
    const result = suggestBranchNames(presence(names), "")
    expect(result.items).toHaveLength(BRANCH_SUGGESTION_LIMIT)
    expect(result.overflowCount).toBe(3)
  })

  it("取得が終わっていないリポジトリがあるあいだは loading", () => {
    expect(
      suggestBranchNames(presence(["main"], { loadedCount: 1 }), "").loading,
    ).toBe(true)
    expect(
      suggestBranchNames(
        presence(["main"], {
          loadedCount: 1,
          failed: [{ path: "a/two", reason: "403" }],
        }),
        "",
      ).loading,
    ).toBe(false)
  })
})
