import { describe, expect, it } from "vitest"
import { evaluateTagPrecheck } from "./precheck"
import type { RepositoryRef, Tag } from "./types"

function repository(): RepositoryRef {
  return { namespace: "acme", name: "widgets" }
}

function tag(name: string): Tag {
  return { name, commitSha: "abc123", webUrl: undefined }
}

describe("evaluateTagPrecheck", () => {
  it("同名のタグが既にあれば duplicate-tag-name を返す", () => {
    const result = evaluateTagPrecheck({
      repository: repository(),
      existingTags: [tag("v1.0.0")],
      nameResolution: { status: "resolved", value: "v1.0.0" },
      hasTargetBranch: true,
      hasCommitsSinceLatestTag: true,
    })

    expect(result).toEqual({ status: "duplicate-tag-name", name: "v1.0.0" })
  })

  it("対象ブランチに最新タグ以降のコミットが無ければ no-commits-since-latest-tag を返す", () => {
    const result = evaluateTagPrecheck({
      repository: repository(),
      existingTags: [tag("v1.0.0")],
      nameResolution: { status: "resolved", value: "v1.0.1" },
      hasTargetBranch: true,
      hasCommitsSinceLatestTag: false,
    })

    expect(result).toEqual({ status: "no-commits-since-latest-tag" })
  })

  it("パターンが自動採番できなければ cannot-resolve-name を返す", () => {
    const result = evaluateTagPrecheck({
      repository: repository(),
      existingTags: [],
      nameResolution: { status: "unresolved", reason: "自動採番できません" },
      hasTargetBranch: true,
      hasCommitsSinceLatestTag: true,
    })

    expect(result).toEqual({
      status: "cannot-resolve-name",
      reason: "自動採番できません",
    })
  })

  it("対象ブランチが無ければ差分の有無を判定せず clear を返す", () => {
    const result = evaluateTagPrecheck({
      repository: repository(),
      existingTags: [],
      nameResolution: { status: "resolved", value: "v1.0.1" },
      hasTargetBranch: false,
      hasCommitsSinceLatestTag: false,
    })

    expect(result).toEqual({ status: "clear" })
  })

  it("問題が無ければ clear を返す", () => {
    const result = evaluateTagPrecheck({
      repository: repository(),
      existingTags: [tag("v1.0.0")],
      nameResolution: { status: "resolved", value: "v1.0.1" },
      hasTargetBranch: true,
      hasCommitsSinceLatestTag: true,
    })

    expect(result).toEqual({ status: "clear" })
  })
})
