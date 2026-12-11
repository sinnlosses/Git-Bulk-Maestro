import { describe, expect, it } from "vitest"
import { toGithubCiRunStatus } from "./ciRuns"

describe("toGithubCiRunStatus", () => {
  it.each([
    ["queued", null, "waiting"],
    ["waiting", null, "waiting"],
    ["pending", null, "waiting"],
    ["requested", null, "waiting"],
    ["in_progress", null, "running"],
    ["completed", "success", "succeeded"],
    ["completed", "failure", "failed"],
    ["completed", "timed_out", "failed"],
    ["completed", "startup_failure", "failed"],
    ["completed", "cancelled", "canceled"],
    ["completed", "skipped", "other"],
    ["completed", "neutral", "other"],
    ["completed", "action_required", "other"],
    ["completed", "stale", "other"],
    ["completed", null, "other"],
  ] as const)(
    "status=%s conclusion=%s は %s",
    (status, conclusion, expected) => {
      expect(toGithubCiRunStatus(status, conclusion)).toBe(expected)
    },
  )

  it("知らない状態は、結果が success でも other に倒す", () => {
    expect(toGithubCiRunStatus("brand_new_status", "success")).toBe("other")
    expect(toGithubCiRunStatus(null, null)).toBe("other")
  })
})
