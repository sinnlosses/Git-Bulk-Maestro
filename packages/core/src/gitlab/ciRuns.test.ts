import { describe, expect, it } from "vitest"
import { findGitlabWorkflow, toGitlabCiRunStatus } from "./ciRuns"

describe("toGitlabCiRunStatus", () => {
  it.each([
    ["created", "waiting"],
    ["waiting_for_resource", "waiting"],
    ["preparing", "waiting"],
    ["pending", "waiting"],
    ["scheduled", "waiting"],
    ["running", "running"],
    ["success", "succeeded"],
    ["failed", "failed"],
    ["canceled", "canceled"],
    ["canceling", "canceled"],
    ["skipped", "other"],
    ["manual", "other"],
  ] as const)("%s は %s", (status, expected) => {
    expect(toGitlabCiRunStatus(status)).toBe(expected)
  })

  it("知らない状態は other に倒す", () => {
    expect(toGitlabCiRunStatus("brand_new_status")).toBe("other")
  })
})

describe("findGitlabWorkflow", () => {
  it("ワークフローを持たないので、通信せずにあるものとして扱う", async () => {
    await expect(findGitlabWorkflow()).resolves.toBe(true)
  })
})
