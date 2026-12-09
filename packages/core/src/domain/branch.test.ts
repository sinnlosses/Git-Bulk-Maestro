import { describe, expect, it } from "vitest"
import {
  describeBranchPrecheck,
  evaluateBranchPrecheck,
  isBranchCreationTarget,
  resolveBranchPattern,
} from "./branch"
import type { Branch, RepositoryRef } from "./types"

const repository: RepositoryRef = { namespace: "acme", name: "widgets" }
const now = new Date(2026, 6, 2, 9, 5)

function branch(name: string): Branch {
  return { name, commitSha: `sha-${name}`, webUrl: undefined }
}

describe("resolveBranchPattern", () => {
  it("日付・リポジトリ名・Namespace を解決する", () => {
    expect(
      resolveBranchPattern(
        "release/{date}-{repo}@{namespace}",
        repository,
        now,
      ),
    ).toEqual({
      status: "resolved",
      value: "release/2026-07-02-widgets@acme",
    })
  })

  it("書式の指定を使う", () => {
    expect(
      resolveBranchPattern("hotfix/{datetime}", repository, now, {
        datetime: "YYYYMMDD-HHmm",
      }),
    ).toEqual({ status: "resolved", value: "hotfix/20260702-0905" })
  })

  it("採番のプレースホルダはブランチ名では使えない", () => {
    expect(
      resolveBranchPattern("release/v{next-patch}", repository, now),
    ).toEqual({
      status: "unresolved",
      reason: "ブランチ名では使えないプレースホルダです: {next-patch}",
    })
  })

  it("閉じていない { は解決できない", () => {
    expect(resolveBranchPattern("release/{date", repository, now).status).toBe(
      "unresolved",
    )
  })
})

describe("evaluateBranchPrecheck", () => {
  const resolved = { status: "resolved", value: "release/x" } as const

  it("元ブランチがあり同名が無ければ clear", () => {
    const result = evaluateBranchPrecheck({
      source: "main",
      sourceBranch: branch("main"),
      nameResolution: resolved,
      existingBranch: undefined,
    })
    expect(result).toEqual({ status: "clear" })
    expect(isBranchCreationTarget(result)).toBe(true)
  })

  it("名前が決まらなければ最優先でそれを返す", () => {
    const result = evaluateBranchPrecheck({
      source: "main",
      sourceBranch: undefined,
      nameResolution: { status: "unresolved", reason: "理由" },
      existingBranch: undefined,
    })
    expect(result).toEqual({ status: "cannot-resolve-name", reason: "理由" })
    expect(isBranchCreationTarget(result)).toBe(false)
  })

  it("元ブランチが無ければ対象外", () => {
    const result = evaluateBranchPrecheck({
      source: "develop",
      sourceBranch: undefined,
      nameResolution: resolved,
      existingBranch: undefined,
    })
    expect(result).toEqual({
      status: "missing-source-branch",
      source: "develop",
    })
    expect(describeBranchPrecheck(result)).toBe(
      "元ブランチがありません: develop",
    )
    expect(isBranchCreationTarget(result)).toBe(false)
  })

  it("同名のブランチがあれば対象外", () => {
    const result = evaluateBranchPrecheck({
      source: "main",
      sourceBranch: branch("main"),
      nameResolution: resolved,
      existingBranch: branch("release/x"),
    })
    expect(result).toEqual({
      status: "duplicate-branch-name",
      name: "release/x",
    })
    expect(describeBranchPrecheck(result)).toBe(
      "同名のブランチがあります: release/x",
    )
    expect(isBranchCreationTarget(result)).toBe(false)
  })
})
