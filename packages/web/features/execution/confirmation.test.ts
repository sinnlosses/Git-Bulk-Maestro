import { describe, expect, it } from "vitest"
import { confirmationOf, isPhraseMatched } from "./confirmation"
import type { WriteRunItem } from "./types"

function changeItem(
  name: string,
  current: string,
  branch: string,
): WriteRunItem {
  return {
    repository: { namespace: "acme", name },
    input: { kind: "change-default-branch", current, branch },
  }
}

describe("confirmationOf", () => {
  it("定義のある種別は、操作名と件数と、まとめた変更の内容を返す", () => {
    expect(
      confirmationOf([
        changeItem("a", "master", "main"),
        changeItem("b", "master", "main"),
        changeItem("c", "develop", "main"),
      ]),
    ).toMatchObject({
      phrase: "change-default",
      count: 3,
      changes: [
        { text: "master → main", count: 2 },
        { text: "develop → main", count: 1 },
      ],
    })
  })

  it("定義の無い種別は確認を求めない", () => {
    expect(
      confirmationOf([
        {
          repository: { namespace: "acme", name: "a" },
          input: { kind: "create-tag", ref: "main", name: "v1" },
        },
      ]),
    ).toBeUndefined()
  })

  it("失敗分のみの再実行の入力(絞った一部)でも、同じ操作名で確認を求める", () => {
    const all = [
      changeItem("a", "master", "main"),
      changeItem("b", "master", "main"),
    ]
    const retried = all.slice(1)

    expect(confirmationOf(retried)?.phrase).toBe(confirmationOf(all)?.phrase)
    expect(confirmationOf(retried)?.count).toBe(1)
  })

  it("対象が空なら確認を求めない", () => {
    expect(confirmationOf([])).toBeUndefined()
  })
})

describe("isPhraseMatched", () => {
  it("完全一致だけを通す", () => {
    expect(isPhraseMatched("change-default", "change-default")).toBe(true)
    expect(isPhraseMatched("change-defaul", "change-default")).toBe(false)
  })

  it("前後の空白と大文字小文字は区別する", () => {
    expect(isPhraseMatched(" change-default", "change-default")).toBe(false)
    expect(isPhraseMatched("change-default ", "change-default")).toBe(false)
    expect(isPhraseMatched("Change-Default", "change-default")).toBe(false)
  })
})
