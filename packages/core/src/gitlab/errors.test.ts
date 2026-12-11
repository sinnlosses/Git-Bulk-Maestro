import { GitbeakerRequestError } from "@gitbeaker/rest"
import { describe, expect, it } from "vitest"
import { toGitlabCiStartError } from "./errors"

function requestError(message: string, status: number) {
  return new GitbeakerRequestError(message, {
    cause: { description: message, request: {}, response: { status } },
  } as ConstructorParameters<typeof GitbeakerRequestError>[1])
}

describe("toGitlabCiStartError", () => {
  it.each([
    [
      400,
      "Pipeline cannot be created: No stages / jobs for this pipeline.",
      "CI の実行を開始できません(CI の設定が手動での開始を許可していません)",
    ],
    [
      400,
      "Pipeline filtered out by workflow rules: rules configuration prevented",
      "CI の実行を開始できません(CI の設定が手動での開始を許可していません)",
    ],
    [
      400,
      "Missing CI config file",
      "CI の実行を開始できません(CI の設定ファイルがありません)",
    ],
    [
      400,
      "Reference not found",
      "CI の実行を開始できません(Reference not found)",
    ],
    [
      403,
      "Forbidden",
      "CI の実行を開始する権限がありません(トークンの権限を確認してください)",
    ],
  ])("%i「%s」の文面", (status, message, reason) => {
    expect(
      toGitlabCiStartError(requestError(message, status), "main").message,
    ).toBe(reason)
  })
})
