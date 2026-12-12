import { GitbeakerRetryError } from "@gitbeaker/rest"
import { describe, expect, it } from "vitest"
import {
  toGitlabCiStartError,
  toGitlabConnectionError,
  toGitlabCreateError,
} from "./errors"
import { gitlabRequestError } from "./testFixtures"

const RATE_LIMITED_REASON =
  "レートリミットに達しました(時間をおいて再実行してください)"

describe("GitLab のレートリミットの分類", () => {
  it.each([
    [
      "429 の GitbeakerRequestError",
      () => gitlabRequestError(429, "Retry later"),
    ],
    [
      "last status code: 429 の GitbeakerRetryError",
      () =>
        new GitbeakerRetryError(
          "Could not successfully complete this request after 10 retries, last status code: 429. Check the applicable rate limits.",
        ),
    ],
  ])("%s は読み取りでも書き込みでも rateLimited", (_name, make) => {
    const error = make()
    const connection = toGitlabConnectionError(error)
    expect(connection.kind).toBe("rateLimited")
    expect(connection.message).toBe(RATE_LIMITED_REASON)
    expect(connection.cause).toBe(error)
    expect(toGitlabCreateError(error, "タグ", "v1")).toMatchObject({
      kind: "rateLimited",
      message: RATE_LIMITED_REASON,
    })
  })

  it("429 以外の GitbeakerRetryError は unknown のまま", () => {
    const error = new GitbeakerRetryError(
      "Could not successfully complete this request after 10 retries, last status code: 502.",
    )
    expect(toGitlabConnectionError(error).kind).toBe("unknown")
  })

  it("403 は、これまでどおり権限の不足", () => {
    const error = gitlabRequestError(403, "Forbidden")
    expect(toGitlabConnectionError(error).kind).toBe("unauthorized")
    expect(toGitlabCreateError(error, "タグ", "v1").message).toBe(
      "タグを作成する権限がありません(トークンの権限を確認してください)",
    )
  })
})

describe("toGitlabCiStartError", () => {
  it.each([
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
  ])("%i「%s」の文面", (status, message, reason) => {
    expect(
      toGitlabCiStartError(gitlabRequestError(status, message), "main").message,
    ).toBe(reason)
  })
})
