import { describe, expect, it } from "vitest"
import {
  type BulkReadMachine,
  discardBulkRead,
  initialBulkRead,
  settleBulkRead,
  startBulkRead,
} from "./readState"

interface Ready {
  rows: readonly string[]
}

function started(): BulkReadMachine<Ready> {
  return startBulkRead(initialBulkRead<Ready>())
}

describe("startBulkRead", () => {
  it("未取得から始めると取得中になる", () => {
    expect(started().state).toEqual({ status: "loading" })
  })

  it("結果・0 件・失敗のどれからでも、始め直すと取得中になり、前の取得の応答を無視する", () => {
    const first = started()
    const settledStates = [
      settleBulkRead(first, first.requestId, {
        status: "ready",
        value: { rows: ["a"] },
      }),
      settleBulkRead(first, first.requestId, { status: "empty" }),
      settleBulkRead(first, first.requestId, {
        status: "error",
        message: "403",
      }),
    ]

    for (const settled of settledStates) {
      const restarted = startBulkRead(settled)

      expect(restarted.state).toEqual({ status: "loading" })
      expect(
        settleBulkRead(restarted, first.requestId, {
          status: "ready",
          value: { rows: ["old"] },
        }),
      ).toBe(restarted)
    }
  })
})

describe("settleBulkRead", () => {
  it("同じ通し番号の応答で、結果を中身ごと持つ", () => {
    const machine = started()

    const settled = settleBulkRead(machine, machine.requestId, {
      status: "ready",
      value: { rows: ["a", "b"] },
    })

    expect(settled.state).toEqual({ status: "ready", rows: ["a", "b"] })
  })

  it("同じ通し番号の応答で対象が 0 件なら 0 件になる", () => {
    const machine = started()

    expect(
      settleBulkRead(machine, machine.requestId, { status: "empty" }).state,
    ).toEqual({ status: "empty" })
  })

  it("同じ通し番号の失敗で、理由を持つ失敗になる", () => {
    const machine = started()

    expect(
      settleBulkRead(machine, machine.requestId, {
        status: "error",
        message: "認証に失敗しました",
      }).state,
    ).toEqual({ status: "error", message: "認証に失敗しました" })
  })

  it("古い応答と古い失敗は、取得中の状態を変えない", () => {
    const first = started()
    const second = startBulkRead(first)

    expect(
      settleBulkRead(second, first.requestId, {
        status: "ready",
        value: { rows: ["old"] },
      }),
    ).toBe(second)
    expect(
      settleBulkRead(second, first.requestId, {
        status: "error",
        message: "old",
      }),
    ).toBe(second)
  })
})

describe("discardBulkRead", () => {
  it("取得中・結果・0 件・失敗のどれからでも未取得に戻し、破棄の前に始めた取得の古い応答を無視する", () => {
    const machine = started()
    const states = [
      machine,
      settleBulkRead(machine, machine.requestId, {
        status: "ready",
        value: { rows: ["a"] },
      }),
      settleBulkRead(machine, machine.requestId, { status: "empty" }),
      settleBulkRead(machine, machine.requestId, {
        status: "error",
        message: "403",
      }),
    ]

    for (const state of states) {
      const discarded = discardBulkRead(state)

      expect(discarded.state).toEqual({ status: "idle" })
      expect(
        settleBulkRead(discarded, machine.requestId, {
          status: "ready",
          value: { rows: ["late"] },
        }),
      ).toBe(discarded)
      expect(
        settleBulkRead(discarded, machine.requestId, {
          status: "error",
          message: "late",
        }),
      ).toBe(discarded)
    }
  })
})
