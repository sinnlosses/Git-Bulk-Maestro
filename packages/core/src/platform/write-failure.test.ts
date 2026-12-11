import { describe, expect, it } from "vitest"
import { writeFailureError, writeFailureReason } from "./write-failure"

const base = { action: "作成", name: "v1", detail: "原文" }

describe("writeFailureReason", () => {
  it("ブランチ作成の文面", () => {
    const branch = { ...base, target: "ブランチ" }
    expect(writeFailureReason({ ...branch, kind: "conflict" })).toBe(
      "同名のブランチが既にあります: v1",
    )
    expect(writeFailureReason({ ...branch, kind: "forbidden" })).toBe(
      "ブランチを作成する権限がありません(トークンの権限を確認してください)",
    )
    expect(writeFailureReason({ ...branch, kind: "rejected" })).toBe(
      "ブランチを作成できません(原文)",
    )
  })

  it("タグ作成の文面", () => {
    const tag = { ...base, target: "タグ" }
    expect(writeFailureReason({ ...tag, kind: "conflict" })).toBe(
      "同名のタグが既にあります: v1",
    )
    expect(writeFailureReason({ ...tag, kind: "forbidden" })).toBe(
      "タグを作成する権限がありません(トークンの権限を確認してください)",
    )
    expect(writeFailureReason({ ...tag, kind: "rejected" })).toBe(
      "タグを作成できません(原文)",
    )
  })
})

describe("writeFailureError", () => {
  it("文面を message に持つ", () => {
    const error = writeFailureError({
      ...base,
      target: "タグ",
      kind: "conflict",
    })
    expect(error).toBeInstanceOf(Error)
    expect(error.message).toBe("同名のタグが既にあります: v1")
  })
})
