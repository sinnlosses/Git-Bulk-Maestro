import { describe, expect, it } from "vitest"
import { toGithubCiStartError } from "./errors"

function requestError(message: string, status: number) {
  return Object.assign(new Error(message), { status })
}

describe("toGithubCiStartError", () => {
  it.each([
    [
      422,
      "Workflow does not have 'workflow_dispatch' trigger",
      "CI の実行を開始できません(CI の設定が手動での開始を許可していません)",
    ],
    [
      422,
      "No ref found for: nope",
      "CI の実行を開始できません(No ref found for: nope)",
    ],
    [
      403,
      "Resource not accessible",
      "CI の実行を開始する権限がありません(トークンの権限を確認してください)",
    ],
  ])("%i「%s」の文面", (status, message, reason) => {
    expect(
      toGithubCiStartError(requestError(message, status), "main").message,
    ).toBe(reason)
  })
})
