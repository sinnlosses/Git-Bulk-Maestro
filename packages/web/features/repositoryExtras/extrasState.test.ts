import type { RepositoryExtras } from "@git-bulk-maestro/core"
import { describe, expect, it } from "vitest"
import {
  discardExtras,
  initialExtras,
  settleExtras,
  startExtras,
} from "./extrasState"

function extras(reason: string): RepositoryExtras {
  return {
    latestTag: { status: "failed", reason },
    latestCi: { status: "ok", value: undefined },
  }
}

describe("startExtras", () => {
  it("全行を取得中にする", () => {
    const started = startExtras(initialExtras(), ["a/x", "a/y"])

    expect([...started.rows]).toEqual([
      ["a/x", { status: "loading" }],
      ["a/y", { status: "loading" }],
    ])
  })
})

describe("settleExtras", () => {
  it("届いた行だけを反映し、他の行に触れない", () => {
    const started = startExtras(initialExtras(), ["a/x", "a/y"])

    const settled = settleExtras(started, started.requestId, "a/x", extras("1"))

    expect(settled.rows.get("a/x")).toEqual({
      status: "loaded",
      extras: extras("1"),
    })
    expect(settled.rows.get("a/y")).toEqual({ status: "loading" })
  })

  it("始め直したあとは、前の取得の応答を無視する", () => {
    const first = startExtras(initialExtras(), ["a/x"])
    const second = startExtras(first, ["a/x"])

    expect(settleExtras(second, first.requestId, "a/x", extras("old"))).toBe(
      second,
    )
  })

  it("破棄したあとは、進行中だった取得の応答を無視する", () => {
    const started = startExtras(initialExtras(), ["a/x"])
    const discarded = discardExtras(started)

    expect(discarded.rows.size).toBe(0)
    expect(settleExtras(discarded, started.requestId, "a/x", extras("x"))).toBe(
      discarded,
    )
  })
})
