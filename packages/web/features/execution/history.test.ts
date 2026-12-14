import { describe, expect, it } from "vitest"
import {
  latestMatchingEntry,
  parseWriteRunHistory,
  toHistoryEntry,
  type WriteRunHistoryEntry,
} from "./history"
import type { WriteRun } from "./types"

const NOW_MS = Date.parse("2026-09-14T00:00:00.000Z")
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000

function isoAt(offsetMs: number): string {
  return new Date(NOW_MS - offsetMs).toISOString()
}

function entry(
  overrides: Partial<WriteRunHistoryEntry> = {},
): WriteRunHistoryEntry {
  return {
    id: "run-1",
    operationLabel: "タグ作成",
    startedAt: isoAt(0),
    targetCount: 1,
    succeededCount: 1,
    failedCount: 0,
    results: [
      {
        repository: { namespace: "acme", name: "repo-1" },
        succeeded: true,
        reason: undefined,
        artifact: { name: "v1.0.0", url: "https://example.com/tags/v1.0.0" },
      },
    ],
    ...overrides,
  }
}

describe("parseWriteRunHistory", () => {
  it("30日より古いレコードを落とす", () => {
    const old = entry({ id: "old", startedAt: isoAt(THIRTY_DAYS_MS + 1) })
    const recent = entry({ id: "recent", startedAt: isoAt(0) })

    const result = parseWriteRunHistory(JSON.stringify([old, recent]), NOW_MS)

    expect(result.map((e) => e.id)).toEqual(["recent"])
  })

  it("ちょうど30日経過したレコードは保持側に倒して残す", () => {
    const boundary = entry({ id: "boundary", startedAt: isoAt(THIRTY_DAYS_MS) })

    const result = parseWriteRunHistory(JSON.stringify([boundary]), NOW_MS)

    expect(result.map((e) => e.id)).toEqual(["boundary"])
  })

  it("JSON として読めない値は空の履歴として扱う", () => {
    expect(parseWriteRunHistory("{ not json", NOW_MS)).toEqual([])
    expect(parseWriteRunHistory("not even json", NOW_MS)).toEqual([])
  })

  it("配列でない値は空の履歴として扱う", () => {
    expect(parseWriteRunHistory(JSON.stringify({}), NOW_MS)).toEqual([])
  })

  it("必須フィールドが欠けたレコードは捨てる", () => {
    const broken = { id: "broken", operationLabel: "タグ作成" }
    const ok = entry({ id: "ok" })

    const result = parseWriteRunHistory(JSON.stringify([broken, ok]), NOW_MS)

    expect(result.map((e) => e.id)).toEqual(["ok"])
  })

  it("日時が読めないレコードは捨てる", () => {
    const broken = entry({ id: "broken", startedAt: "not-a-date" })
    const ok = entry({ id: "ok" })

    const result = parseWriteRunHistory(JSON.stringify([broken, ok]), NOW_MS)

    expect(result.map((e) => e.id)).toEqual(["ok"])
  })

  it("results の中身が壊れているレコードは全体を捨てる", () => {
    // `results[0].repository.name` が欠けている、壊れた生データ。`entry()` は正しい形しか
    // 作れないので、ここだけ素のオブジェクトを直接組み立てる(`as` によるキャストを避けるため)。
    const broken: Record<string, unknown> = {
      ...entry({ id: "broken" }),
      results: [{ repository: { namespace: "acme" } }],
    }
    const ok = entry({ id: "ok" })

    const result = parseWriteRunHistory(JSON.stringify([broken, ok]), NOW_MS)

    expect(result.map((e) => e.id)).toEqual(["ok"])
  })

  it("新しい順(実行開始が新しい順)に並べる", () => {
    const oldest = entry({ id: "oldest", startedAt: isoAt(2000) })
    const newest = entry({ id: "newest", startedAt: isoAt(0) })
    const middle = entry({ id: "middle", startedAt: isoAt(1000) })

    const result = parseWriteRunHistory(
      JSON.stringify([oldest, newest, middle]),
      NOW_MS,
    )

    expect(result.map((e) => e.id)).toEqual(["newest", "middle", "oldest"])
  })
})

// `gcon:write-run-history` に保存済みの値。型から組み立てると型の変更に入力が追随して
// しまうため、保存されている文字列そのものを入力にする。
const STORED_TAG_RECORD = `{"id":"1789000000000-1","operationLabel":"タグ作成","startedAt":"2026-09-13T00:00:00.000Z","targetCount":3,"succeededCount":2,"failedCount":1,"results":[{"repository":{"namespace":"acme","name":"repo-1"},"succeeded":true,"artifact":{"name":"v1.0.0","url":"https://example.com/tags/v1.0.0"}},{"repository":{"namespace":"acme","name":"repo-2"},"succeeded":true,"artifact":{"name":"v1.0.0"}},{"repository":{"namespace":"acme","name":"repo-3"},"succeeded":false,"reason":"権限がありません"}]}`
const STORED_BRANCH_RECORD = `{"id":"1788990000000-2","operationLabel":"ブランチ作成","startedAt":"2026-09-12T00:00:00.000Z","targetCount":1,"succeededCount":1,"failedCount":0,"results":[{"repository":{"namespace":"acme","name":"widgets"},"succeeded":true,"artifact":{"name":"release/x","url":"https://example.com/tree/release/x"}}]}`

describe("parseWriteRunHistory(保存済みの値)", () => {
  it("変更前の形のタグ作成の記録を、成功と失敗の行ごとに読める", () => {
    const [record] = parseWriteRunHistory(`[${STORED_TAG_RECORD}]`, NOW_MS)

    expect(record).toEqual({
      id: "1789000000000-1",
      operationLabel: "タグ作成",
      startedAt: "2026-09-13T00:00:00.000Z",
      targetCount: 3,
      succeededCount: 2,
      failedCount: 1,
      results: [
        {
          repository: { namespace: "acme", name: "repo-1" },
          succeeded: true,
          reason: undefined,
          artifact: { name: "v1.0.0", url: "https://example.com/tags/v1.0.0" },
        },
        {
          repository: { namespace: "acme", name: "repo-2" },
          succeeded: true,
          reason: undefined,
          artifact: { name: "v1.0.0", url: undefined },
        },
        {
          repository: { namespace: "acme", name: "repo-3" },
          succeeded: false,
          reason: "権限がありません",
          artifact: undefined,
        },
      ],
    })
  })

  it("変更前の形のブランチ作成の記録を、操作名で引ける", () => {
    const entries = parseWriteRunHistory(
      `[${STORED_TAG_RECORD},${STORED_BRANCH_RECORD}]`,
      NOW_MS,
    )

    expect(latestMatchingEntry(entries, "ブランチ作成")).toEqual({
      id: "1788990000000-2",
      operationLabel: "ブランチ作成",
      startedAt: "2026-09-12T00:00:00.000Z",
      targetCount: 1,
      succeededCount: 1,
      failedCount: 0,
      results: [
        {
          repository: { namespace: "acme", name: "widgets" },
          succeeded: true,
          reason: undefined,
          artifact: {
            name: "release/x",
            url: "https://example.com/tree/release/x",
          },
        },
      ],
    })
    expect(latestMatchingEntry(entries, "タグ作成")?.id).toBe("1789000000000-1")
  })
})

describe("toHistoryEntry", () => {
  it("アクセストークンを含まず、件数と結果を run から作る", () => {
    const run: WriteRun = {
      id: "run-1",
      operationLabel: "タグ作成",
      startedAt: new Date(NOW_MS),
      items: [
        {
          repository: { namespace: "acme", name: "repo-1" },
          input: { kind: "create-tag", ref: "main", name: "v1.0.0" },
        },
        {
          repository: { namespace: "acme", name: "repo-2" },
          input: { kind: "create-tag", ref: "main", name: "v1.0.0" },
        },
      ],
      outcomes: [
        {
          status: "fulfilled",
          repository: { namespace: "acme", name: "repo-1" },
          value: {
            kind: "create-tag",
            value: {
              name: "v1.0.0",
              commitSha: "abc",
              webUrl: "https://example.com/tags/v1.0.0",
            },
          },
        },
        {
          status: "rejected",
          repository: { namespace: "acme", name: "repo-2" },
          reason: "403 Forbidden",
        },
      ],
    }

    const result = toHistoryEntry(run)

    expect(result).toEqual({
      id: "run-1",
      operationLabel: "タグ作成",
      startedAt: new Date(NOW_MS).toISOString(),
      targetCount: 2,
      succeededCount: 1,
      failedCount: 1,
      results: [
        {
          repository: { namespace: "acme", name: "repo-1" },
          succeeded: true,
          reason: undefined,
          artifact: { name: "v1.0.0", url: "https://example.com/tags/v1.0.0" },
        },
        {
          repository: { namespace: "acme", name: "repo-2" },
          succeeded: false,
          reason: "403 Forbidden",
          artifact: undefined,
        },
      ],
    })
  })
})

describe("toHistoryEntry(ブランチ作成)", () => {
  it("作成したブランチの名前とページの URL を残す", () => {
    const run: WriteRun = {
      id: "run-branch",
      operationLabel: "ブランチ作成",
      startedAt: new Date(NOW_MS),
      items: [
        {
          repository: { namespace: "acme", name: "widgets" },
          input: { kind: "create-branch", source: "main", name: "release/x" },
        },
      ],
      outcomes: [
        {
          status: "fulfilled",
          repository: { namespace: "acme", name: "widgets" },
          value: {
            kind: "create-branch",
            value: {
              name: "release/x",
              commitSha: "sha",
              webUrl: "https://example.com/tree/release/x",
            },
          },
        },
      ],
    }

    expect(toHistoryEntry(run).results).toEqual([
      {
        repository: { namespace: "acme", name: "widgets" },
        succeeded: true,
        reason: undefined,
        artifact: {
          name: "release/x",
          url: "https://example.com/tree/release/x",
        },
      },
    ])
  })
})

describe("latestMatchingEntry", () => {
  it("操作名が一致する先頭のレコードを返す(新しい順の前提)", () => {
    const entries = [
      entry({ id: "branch-1", operationLabel: "ブランチ作成" }),
      entry({ id: "tag-1", operationLabel: "タグ作成" }),
      entry({ id: "tag-2", operationLabel: "タグ作成" }),
    ]

    expect(latestMatchingEntry(entries, "タグ作成")?.id).toBe("tag-1")
  })

  it("一致するレコードが無ければ undefined を返す", () => {
    expect(latestMatchingEntry([entry()], "ブランチ作成")).toBeUndefined()
  })
})
