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

describe("writeFailureReason の拒否の原因", () => {
  const ci = {
    ...base,
    target: "CI の実行",
    action: "開始",
    kind: "rejected" as const,
  }

  it("原因ごとに中立の日本語を括弧に入れる", () => {
    expect(writeFailureReason({ ...ci, cause: "dispatchDisabled" })).toBe(
      "CI の実行を開始できません(CI の設定が手動での開始を許可していません)",
    )
    expect(writeFailureReason({ ...ci, cause: "ciConfigMissing" })).toBe(
      "CI の実行を開始できません(CI の設定ファイルがありません)",
    )
  })

  it("原因が無いときは原文を括弧に入れる", () => {
    expect(writeFailureReason(ci)).toBe("CI の実行を開始できません(原文)")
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
