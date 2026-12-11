import { describe, expect, it } from "vitest"
import {
  parseWriteRunHistory,
  type WriteRunHistoryEntry,
  type WriteRunHistoryResult,
} from "../execution/history"
import { toHistoryListItems } from "./historyList"
import { toPreviousRunRows, toPreviousRunState } from "./previousRun"

const NOW_MS = Date.parse("2026-09-14T00:00:00.000Z")
const DAY_MS = 24 * 60 * 60 * 1000

function isoAt(offsetMs: number): string {
  return new Date(NOW_MS - offsetMs).toISOString()
}

function success(
  namespace: string,
  name: string,
  withUrl = true,
): WriteRunHistoryResult {
  return {
    repository: { namespace, name },
    succeeded: true,
    reason: undefined,
    artifact: {
      name: "v1.0.0",
      url: withUrl ? `https://example.com/${name}` : undefined,
    },
  }
}

function failure(namespace: string, name: string): WriteRunHistoryResult {
  return {
    repository: { namespace, name },
    succeeded: false,
    reason: "権限がありません",
    artifact: undefined,
  }
}

function entry(
  overrides: Partial<WriteRunHistoryEntry> = {},
): WriteRunHistoryEntry {
  const results = overrides.results ?? [success("acme", "repo-1")]
  return {
    id: "run-1",
    operationLabel: "タグ作成",
    startedAt: isoAt(0),
    targetCount: results.length,
    succeededCount: results.filter((r) => r.succeeded).length,
    failedCount: results.filter((r) => !r.succeeded).length,
    results,
    ...overrides,
  }
}

describe("toHistoryListItems", () => {
  it("保存の文字列から、30日超と壊れた記録を除いて新しい順に並べる", () => {
    const raw = JSON.stringify([
      entry({ id: "middle", startedAt: isoAt(DAY_MS) }),
      entry({ id: "newest", startedAt: isoAt(0) }),
      entry({ id: "oldest", startedAt: isoAt(2 * DAY_MS) }),
      entry({ id: "expired", startedAt: isoAt(30 * DAY_MS + 1) }),
      { ...entry({ id: "broken" }), results: [{ repository: "x" }] },
    ])

    const items = toHistoryListItems(parseWriteRunHistory(raw, NOW_MS))

    expect(items.map((item) => item.id)).toEqual(["newest", "middle", "oldest"])
  })

  it("1つの Namespace だけの実行は namespaces が1要素になる", () => {
    const [item] = toHistoryListItems([
      entry({ results: [success("acme", "a"), failure("acme", "b")] }),
    ])

    expect(item?.namespaces).toEqual(["acme"])
  })

  it("複数の Namespace は初めて出た順で重複なしに並べる", () => {
    const [item] = toHistoryListItems([
      entry({
        results: [success("b", "x"), success("a", "y"), success("b", "z")],
      }),
    ])

    expect(item?.namespaces).toEqual(["b", "a"])
  })

  it("成功の行は作成物を、失敗の行は理由を持つ", () => {
    const [item] = toHistoryListItems([
      entry({ results: [success("acme", "ok"), failure("acme", "ng")] }),
    ])

    expect(item?.rows).toEqual([
      {
        repository: "acme/ok",
        succeeded: true,
        reason: undefined,
        artifactName: "v1.0.0",
        artifactUrl: "https://example.com/ok",
      },
      {
        repository: "acme/ng",
        succeeded: false,
        reason: "権限がありません",
        artifactName: undefined,
        artifactUrl: undefined,
      },
    ])
  })

  it("作成物のリンクが無い成功の行は artifactUrl が undefined", () => {
    const [item] = toHistoryListItems([
      entry({ results: [success("acme", "ok", false)] }),
    ])

    expect(item?.rows[0]?.artifactName).toBe("v1.0.0")
    expect(item?.rows[0]?.artifactUrl).toBeUndefined()
  })

  it("結果の行も件数も落とさず入力のまま残す", () => {
    const first = entry({
      id: "a",
      results: [success("acme", "a1"), failure("acme", "a2")],
      targetCount: 2,
      succeededCount: 1,
      failedCount: 1,
    })
    const second = entry({
      id: "b",
      results: [success("acme", "b1"), success("acme", "b2")],
      targetCount: 2,
      succeededCount: 2,
      failedCount: 0,
    })

    const items = toHistoryListItems([first, second])

    expect(items.map((item) => item.rows.length)).toEqual([2, 2])
    expect(
      items.map((item) => [
        item.targetCount,
        item.succeededCount,
        item.failedCount,
      ]),
    ).toEqual([
      [2, 1, 1],
      [2, 2, 0],
    ])
  })

  it("0件の入力は空の配列", () => {
    expect(toHistoryListItems([])).toEqual([])
  })
})

describe("toPreviousRunState", () => {
  it("rows は toPreviousRunRows と等しい", () => {
    const source = entry({
      results: [success("acme", "ok"), failure("acme", "ng")],
    })

    const state = toPreviousRunState(source)

    expect(state.status).toBe("available")
    if (state.status === "available") {
      expect(state.rows).toEqual(toPreviousRunRows(source))
    }
  })
})
