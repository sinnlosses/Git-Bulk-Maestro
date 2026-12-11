import { describe, expect, it } from "vitest"
import {
  toGithubCiStartError,
  toGithubConnectionError,
  toGithubCreateError,
} from "./errors"

function requestError(
  message: string,
  status: number,
  headers: Record<string, string> = {},
) {
  return Object.assign(new Error(message), { status, response: { headers } })
}

const RATE_LIMITED_REASON =
  "レートリミットに達しました(時間をおいて再実行してください)"

describe("GitHub のレートリミットの分類", () => {
  it.each([
    ["429", requestError("Too Many Requests", 429)],
    [
      "403 と x-ratelimit-remaining: 0",
      requestError("Forbidden", 403, { "x-ratelimit-remaining": "0" }),
    ],
    [
      "403 と retry-after",
      requestError("Forbidden", 403, { "retry-after": "60" }),
    ],
    [
      "403 と rate limit を含む文面",
      requestError("You have exceeded a Secondary Rate Limit", 403),
    ],
  ])("%s は読み取りでも書き込みでも rateLimited", (_name, error) => {
    const connection = toGithubConnectionError(error)
    expect(connection.kind).toBe("rateLimited")
    expect(connection.message).toBe(RATE_LIMITED_REASON)
    expect(connection.cause).toBe(error)
    const create = toGithubCreateError(error, "タグ", "v1")
    expect(create).toMatchObject({
      kind: "rateLimited",
      message: RATE_LIMITED_REASON,
    })
  })

  it("ヘッダも文面も無い 403 は、これまでどおり権限の不足", () => {
    const error = requestError("Forbidden", 403, {
      "x-ratelimit-remaining": "4999",
    })
    expect(toGithubConnectionError(error).kind).toBe("unauthorized")
    expect(toGithubCreateError(error, "タグ", "v1").message).toBe(
      "タグを作成する権限がありません(トークンの権限を確認してください)",
    )
  })
})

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
