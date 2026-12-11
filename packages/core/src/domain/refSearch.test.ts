import { describe, expect, it, vi } from "vitest"
import {
  computeRefSearchRow,
  createRefMatcher,
  describeRefSearchStatus,
  isRefSearchMatched,
  parseRefSearchType,
} from "./refSearch"
import type { Branch, RefList, Tag } from "./types"

const repository = { namespace: "acme", name: "widgets" }

function branch(name: string): Branch {
  return { name, commitSha: "b".repeat(40), webUrl: `https://x/tree/${name}` }
}

function tag(name: string): Tag {
  return { name, commitSha: "a".repeat(40), webUrl: `https://x/tree/${name}` }
}

function adapter(
  branches: RefList<Branch>,
  tags: RefList<Tag>,
): {
  listBranches: ReturnType<typeof vi.fn<() => Promise<RefList<Branch>>>>
  listAllTags: ReturnType<typeof vi.fn<() => Promise<RefList<Tag>>>>
} {
  return {
    listBranches: vi.fn(async () => branches),
    listAllTags: vi.fn(async () => tags),
  }
}

function matcherOf(text: string, mode: "partial" | "regex") {
  const result = createRefMatcher(text, mode)
  if (result.status !== "valid") throw new Error(result.message)
  return result.matches
}

describe("createRefMatcher", () => {
  it("部分一致は大文字と小文字を区別しない", () => {
    const matches = matcherOf("Release", "partial")
    expect(matches("release/2026-07")).toBe(true)
    expect(matches("hotfix/RELEASE-1")).toBe(true)
    expect(matches("main")).toBe(false)
  })

  it("正規表現は名前の一部に一致すれば当たりで、大文字と小文字を区別する", () => {
    const matches = matcherOf("^v\\d+\\.", "regex")
    expect(matches("v2.1.0")).toBe(true)
    expect(matches("rc-v2.1.0")).toBe(false)
    expect(matcherOf("2026", "regex")("release/2026-07")).toBe(true)
    expect(matcherOf("RELEASE", "regex")("release/1")).toBe(false)
  })

  it("不正な正規表現と空の検索語は例外にせず invalid を返す", () => {
    expect(createRefMatcher("(", "regex").status).toBe("invalid")
    expect(createRefMatcher("", "partial").status).toBe("invalid")
    expect(createRefMatcher("   ", "partial").status).toBe("invalid")
    expect(createRefMatcher("   ", "regex").status).toBe("invalid")
    expect(matcherOf(" a", "partial")("x a")).toBe(true)
    expect(matcherOf(" a", "partial")("xa")).toBe(false)
    expect(createRefMatcher("(", "partial").status).toBe("valid")
  })
})

describe("parseRefSearchType", () => {
  it("3種類だけを受け付ける", () => {
    expect(parseRefSearchType("branch")).toEqual({
      status: "valid",
      type: "branch",
    })
    expect(parseRefSearchType("all").status).toBe("valid")
    expect(parseRefSearchType("branches").status).toBe("invalid")
  })
})

describe("computeRefSearchRow", () => {
  const branches = {
    refs: [branch("release/1"), branch("main")],
    truncated: false,
  }
  const tags = { refs: [tag("v1.0.0"), tag("release-tag")], truncated: false }

  it("種別が all ならブランチとタグの両方から一致を集める", async () => {
    const row = await computeRefSearchRow(
      adapter(branches, tags),
      repository,
      "all",
      matcherOf("release", "partial"),
    )
    expect(row.status).toBe("matched")
    expect(row.matches.map((m) => `${m.kind}:${m.name}`)).toEqual([
      "branch:release/1",
      "tag:release-tag",
    ])
  })

  it("種別の指定していない側の一覧は取得しない", async () => {
    const onlyBranch = adapter(branches, tags)
    await computeRefSearchRow(onlyBranch, repository, "branch", () => true)
    expect(onlyBranch.listAllTags).not.toHaveBeenCalled()

    const onlyTag = adapter(branches, tags)
    const row = await computeRefSearchRow(
      onlyTag,
      repository,
      "tag",
      () => true,
    )
    expect(onlyTag.listBranches).not.toHaveBeenCalled()
    expect(row.matches.every((m) => m.kind === "tag")).toBe(true)
  })

  it("一致が無いリポジトリも一致なしの行として残る", async () => {
    const row = await computeRefSearchRow(
      adapter(branches, tags),
      repository,
      "all",
      matcherOf("nothing", "partial"),
    )
    expect(row).toEqual({
      status: "unmatched",
      repository,
      matches: [],
      truncated: false,
    })
    expect(describeRefSearchStatus(row)).toBe("一致なし")
    expect(isRefSearchMatched(row)).toBe(false)
  })

  it("どちらかの一覧が上限に達していれば truncated になる", async () => {
    const row = await computeRefSearchRow(
      adapter(branches, { refs: [], truncated: true }),
      repository,
      "all",
      matcherOf("release", "partial"),
    )
    expect(row.truncated).toBe(true)
    expect(describeRefSearchStatus(row)).toBe("一致あり")
    expect(isRefSearchMatched(row)).toBe(true)
  })
})
