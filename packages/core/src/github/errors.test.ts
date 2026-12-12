import { describe, expect, it } from "vitest"
import { toGithubConnectionError, toGithubCreateError } from "./errors"
import { githubRequestError } from "./testFixtures"

const RATE_LIMITED_REASON =
  "レートリミットに達しました(時間をおいて再実行してください)"

describe("GitHub のレートリミットの分類", () => {
  it.each([
    ["429", githubRequestError(429, "Too Many Requests")],
    [
      "403 と x-ratelimit-remaining: 0",
      githubRequestError(403, "Forbidden", { "x-ratelimit-remaining": "0" }),
    ],
    [
      "403 と retry-after",
      githubRequestError(403, "Forbidden", { "retry-after": "60" }),
    ],
    [
      "403 と rate limit を含む文面",
      githubRequestError(403, "You have exceeded a Secondary Rate Limit"),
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
    const error = githubRequestError(403, "Forbidden", {
      "x-ratelimit-remaining": "4999",
    })
    expect(toGithubConnectionError(error).kind).toBe("unauthorized")
    expect(toGithubCreateError(error, "タグ", "v1").message).toBe(
      "タグを作成する権限がありません(トークンの権限を確認してください)",
    )
  })
})
