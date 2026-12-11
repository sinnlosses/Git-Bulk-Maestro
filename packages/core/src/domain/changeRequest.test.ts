import { describe, expect, it, vi } from "vitest"
import {
  computeChangeRequestPreviewRow,
  describeChangeRequestPrecheck,
  evaluateChangeRequestPrecheck,
  isChangeRequestTarget,
  resolveChangeRequestTarget,
  resolveChangeRequestTitle,
} from "./changeRequest"
import type { Branch, ChangeRequest, RepositoryRef } from "./types"

const repository: RepositoryRef = { namespace: "acme", name: "widgets" }
const now = new Date(2026, 6, 2, 9, 5)

function branch(name: string): Branch {
  return { name, commitSha: `sha-${name}`, webUrl: undefined }
}

const existing: ChangeRequest = {
  number: 7,
  title: "Release",
  draft: false,
  webUrl: "https://example.com/7",
}

describe("resolveChangeRequestTitle", () => {
  const context = {
    repository,
    source: "release/x",
    target: "main",
    now,
  }

  it("6つのプレースホルダを解決する", () => {
    expect(
      resolveChangeRequestTitle(
        "{source} -> {target} {repo}@{namespace} {date} {datetime}",
        context,
      ),
    ).toEqual({
      status: "resolved",
      value: "release/x -> main widgets@acme 2026-07-02 2026-07-02-0905",
    })
  })

  it("書式の指定を使う", () => {
    expect(
      resolveChangeRequestTitle("Release {date}", {
        ...context,
        formats: { date: "YYYYMMDD" },
      }),
    ).toEqual({ status: "resolved", value: "Release 20260702" })
  })

  it("不明なプレースホルダは解決できない", () => {
    expect(resolveChangeRequestTitle("Release {nope}", context)).toEqual({
      status: "unresolved",
      reason: "不明なプレースホルダです: {nope}",
    })
  })

  it("採番のプレースホルダはタイトルでは使えない", () => {
    expect(resolveChangeRequestTitle("v{next-patch}", context)).toEqual({
      status: "unresolved",
      reason:
        "変更リクエストのタイトルでは使えないプレースホルダです: {next-patch}",
    })
  })

  it("閉じていない { は解決できない", () => {
    expect(resolveChangeRequestTitle("Release {date", context).status).toBe(
      "unresolved",
    )
  })
})

describe("resolveChangeRequestTarget", () => {
  it("空なら既定ブランチ、入力があればそれを使う", () => {
    expect(resolveChangeRequestTarget("", "develop")).toBe("develop")
    expect(resolveChangeRequestTarget("  ", "develop")).toBe("develop")
    expect(resolveChangeRequestTarget("main", "develop")).toBe("main")
  })
})

describe("evaluateChangeRequestPrecheck", () => {
  const base = {
    source: "release/x",
    target: "main",
    titleResolution: { status: "resolved", value: "Release" },
    sourceExists: true,
    targetExists: true,
    hasDifference: true,
    existingChangeRequest: undefined,
  } as const

  it("問題が無ければ clear で、対象になる", () => {
    const result = evaluateChangeRequestPrecheck(base)
    expect(result).toEqual({ status: "clear" })
    expect(isChangeRequestTarget(result)).toBe(true)
  })

  it("タイトルが決まらない", () => {
    const result = evaluateChangeRequestPrecheck({
      ...base,
      titleResolution: { status: "unresolved", reason: "理由" },
    })
    expect(result).toEqual({ status: "cannot-resolve-title", reason: "理由" })
    expect(isChangeRequestTarget(result)).toBe(false)
  })

  it("ソースブランチが無い", () => {
    expect(
      evaluateChangeRequestPrecheck({
        ...base,
        sourceExists: false,
        hasDifference: undefined,
      }),
    ).toEqual({ status: "missing-source-branch", source: "release/x" })
  })

  it("ターゲットブランチが無い", () => {
    expect(
      evaluateChangeRequestPrecheck({
        ...base,
        targetExists: false,
        hasDifference: undefined,
      }),
    ).toEqual({ status: "missing-target-branch", target: "main" })
  })

  it("ソースとターゲットが同じ", () => {
    expect(
      evaluateChangeRequestPrecheck({
        ...base,
        source: "main",
        hasDifference: undefined,
      }),
    ).toEqual({ status: "same-branch", branch: "main" })
  })

  it("取り込む差分がない", () => {
    expect(
      evaluateChangeRequestPrecheck({ ...base, hasDifference: false }),
    ).toEqual({
      status: "no-difference",
      source: "release/x",
      target: "main",
    })
  })

  it("同じ組のオープンな変更リクエストが既にある", () => {
    const result = evaluateChangeRequestPrecheck({
      ...base,
      existingChangeRequest: existing,
    })
    expect(result).toEqual({ status: "existing-change-request", existing })
    expect(describeChangeRequestPrecheck(result)).toBe(
      "オープンな変更リクエストが既にあります: #7",
    )
  })

  it("複数に当たるときは、タイトル → ソース → ターゲット → 同一 → 差分 → 既存の順で返す", () => {
    expect(
      evaluateChangeRequestPrecheck({
        ...base,
        titleResolution: { status: "unresolved", reason: "理由" },
        sourceExists: false,
      }).status,
    ).toBe("cannot-resolve-title")
    expect(
      evaluateChangeRequestPrecheck({
        ...base,
        sourceExists: false,
        targetExists: false,
      }).status,
    ).toBe("missing-source-branch")
    expect(
      evaluateChangeRequestPrecheck({
        ...base,
        hasDifference: false,
        existingChangeRequest: existing,
      }).status,
    ).toBe("no-difference")
  })
})

describe("computeChangeRequestPreviewRow", () => {
  function fakeAdapter(options: {
    branches: readonly string[]
    ahead?: boolean
    existing?: ChangeRequest
  }) {
    return {
      findBranch: vi.fn(async (_: RepositoryRef, name: string) =>
        options.branches.includes(name) ? branch(name) : undefined,
      ),
      hasCommitsAhead: vi.fn(async () => options.ahead ?? true),
      findOpenChangeRequest: vi.fn(async () => options.existing),
    }
  }

  function calls(adapter: ReturnType<typeof fakeAdapter>): number {
    return (
      adapter.findBranch.mock.calls.length +
      adapter.hasCommitsAhead.mock.calls.length +
      adapter.findOpenChangeRequest.mock.calls.length
    )
  }

  const input = {
    source: "release/x",
    target: "",
    titlePattern: "Release {source} -> {target}",
    now,
  }

  it("ターゲットが空なら既定ブランチで解決し、4リクエストで判定する", async () => {
    const adapter = fakeAdapter({ branches: ["release/x", "develop"] })

    const row = await computeChangeRequestPreviewRow(
      adapter,
      repository,
      "develop",
      input,
    )

    expect(row).toEqual({
      repository,
      source: "release/x",
      target: "develop",
      titleResolution: {
        status: "resolved",
        value: "Release release/x -> develop",
      },
      precheck: { status: "clear" },
    })
    expect(calls(adapter)).toBe(4)
    expect(adapter.hasCommitsAhead).toHaveBeenCalledWith(
      repository,
      "release/x",
      "develop",
    )
  })

  it("ブランチが欠けていれば、比較と検索のリクエストを出さない", async () => {
    const adapter = fakeAdapter({ branches: ["develop"] })

    const row = await computeChangeRequestPreviewRow(
      adapter,
      repository,
      "develop",
      input,
    )

    expect(row.precheck).toEqual({
      status: "missing-source-branch",
      source: "release/x",
    })
    expect(calls(adapter)).toBe(2)
  })

  it("既存の変更リクエストを事前チェックに載せる", async () => {
    const adapter = fakeAdapter({
      branches: ["release/x", "main"],
      existing,
    })

    const row = await computeChangeRequestPreviewRow(
      adapter,
      repository,
      "develop",
      { ...input, target: "main" },
    )

    expect(row.target).toBe("main")
    expect(row.precheck).toEqual({
      status: "existing-change-request",
      existing,
    })
  })
})
