import { describe, expect, it } from "vitest"
import type { PlatformAdapter } from "../platform/adapter"
import {
  computeDiffRow,
  DIFF_STATUS_LABEL,
  type DiffRow,
  describeDiffStatus,
  describeRefSpec,
  isDiffChanged,
  parseRefSpec,
  type RefSpec,
  resolveRef,
} from "./diff"
import type { Branch, Comparison, DatedTag, Tag } from "./types"

const repository = { namespace: "acme", name: "widgets" }

function tag(name: string): Tag {
  return { name, commitSha: "deadbeef", webUrl: undefined }
}

const DEFAULT: RefSpec = { kind: "default" }
const LATEST: RefSpec = { kind: "latest-tag" }

describe("parseRefSpec", () => {
  it("3種類の指定を解釈する", () => {
    expect(parseRefSpec("@default")).toEqual({ status: "valid", spec: DEFAULT })
    expect(parseRefSpec("@latest-tag")).toEqual({
      status: "valid",
      spec: LATEST,
    })
    expect(parseRefSpec(" release/1 ")).toEqual({
      status: "valid",
      spec: { kind: "name", name: "release/1" },
    })
  })

  it("空文字と未知の @ 指定は入力の誤り", () => {
    expect(parseRefSpec("  ").status).toBe("invalid")
    expect(parseRefSpec("@latest").status).toBe("invalid")
    expect(parseRefSpec("@previous").status).toBe("invalid")
  })

  it("describeRefSpec は入力と同じ表記に戻す", () => {
    for (const text of ["@default", "@latest-tag", "main"]) {
      const parsed = parseRefSpec(text)
      if (parsed.status !== "valid") throw new Error("解釈できる")
      expect(describeRefSpec(parsed.spec)).toBe(text)
    }
  })

  it("@latest-tag:<文字列> は名前に含む文字列つきの最新タグで、表記は往復する", () => {
    const parsed = parseRefSpec(" @latest-tag:v1 ")
    expect(parsed).toEqual({
      status: "valid",
      spec: { kind: "latest-tag", contains: "v1" },
    })
    if (parsed.status !== "valid") throw new Error("解釈できる")
    expect(describeRefSpec(parsed.spec)).toBe("@latest-tag:v1")
  })

  it("@latest-tag: の後ろが空なら文字列なしの @latest-tag", () => {
    expect(parseRefSpec("@latest-tag:  ")).toEqual({
      status: "valid",
      spec: LATEST,
    })
  })
})

function datedTag(name: string, committedAt: string): DatedTag {
  return { ...tag(name), committedAt }
}

describe("resolveRef", () => {
  const tags = [tag("v1.0.0"), tag("v1.2.0"), tag("v1.1.0")]
  const context = {
    defaultBranch: "trunk",
    tags,
    matchingTags: [],
    branchExists: false,
  }

  it("文字列つきの @latest-tag は、入力の並びや名前の大小によらず、コミット日時が最新のタグ", () => {
    const spec: RefSpec = { kind: "latest-tag", contains: "build" }
    const matchingTags = [
      datedTag("build-20260601", "2026-05-01T00:00:00Z"),
      datedTag("build-20260515", "2026-05-20T00:00:00Z"),
      datedTag("build-20260520", "2026-05-10T00:00:00Z"),
    ]
    for (const order of [matchingTags, [...matchingTags].reverse()]) {
      expect(resolveRef(spec, { ...context, matchingTags: order })).toEqual({
        status: "resolved",
        name: "build-20260515",
      })
    }
  })

  it("文字列つきの @latest-tag は、一致するタグが無ければその旨の理由で解決できない", () => {
    expect(
      resolveRef({ kind: "latest-tag", contains: "build" }, context),
    ).toEqual({
      status: "unresolvable",
      reason: "名前に「build」を含むタグがありません",
    })
  })

  it("@default は既定のブランチ", () => {
    expect(resolveRef(DEFAULT, context)).toEqual({
      status: "resolved",
      name: "trunk",
    })
  })

  it("@latest-tag は大きいほうから1番目のタグ", () => {
    expect(resolveRef(LATEST, context)).toEqual({
      status: "resolved",
      name: "v1.2.0",
    })
  })

  it("名前は、同名のブランチがあれば解決し、無ければ同名のタグがあっても解決できない", () => {
    const spec = (name: string): RefSpec => ({ kind: "name", name })
    expect(resolveRef(spec("dev"), { ...context, branchExists: true })).toEqual(
      { status: "resolved", name: "dev" },
    )
    expect(resolveRef(spec("v1.0.0"), context)).toEqual({
      status: "unresolvable",
      reason: "ブランチがありません: v1.0.0",
    })
  })

  it("タグが無ければ、@latest-tag は解決できない", () => {
    expect(resolveRef(LATEST, { ...context, tags: [] })).toEqual({
      status: "unresolvable",
      reason: "タグがありません",
    })
  })

  it.each([{ names: ["stable", "nightly"] }, { names: ["v1.0.0-rc.1"] }])(
    "基準を満たすタグが無ければ、@latest-tag はその旨の理由で解決できない($names)",
    ({ names }) => {
      expect(resolveRef(LATEST, { ...context, tags: names.map(tag) })).toEqual({
        status: "unresolvable",
        reason: "プレリリースでない semver のタグがありません",
      })
    },
  )
})

function comparison(total: number): Comparison {
  return {
    total,
    commits: Array.from({ length: total }, (_, index) => ({
      sha: `sha${index}`,
      title: `commit ${index}`,
      author: "someone",
      committedAt: "2026-01-01T00:00:00Z",
      webUrl: undefined,
    })),
    webUrl: "https://example.com/compare",
  }
}

function fakeAdapter(
  options: {
    tags?: Tag[]
    datedTags?: DatedTag[]
    branches?: string[]
    total?: number
    failCompare?: boolean
  } = {},
) {
  const calls: string[] = []
  const value: Pick<
    PlatformAdapter,
    "listTags" | "listTagsContaining" | "findBranch" | "compareRefs"
  > = {
    listTags: async () => {
      calls.push("listTags")
      return options.tags ?? []
    },
    listTagsContaining: async (_repository, text) => {
      calls.push(`listTagsContaining:${text}`)
      return (options.datedTags ?? []).filter((dated) =>
        dated.name.includes(text),
      )
    },
    findBranch: async (_repository, name): Promise<Branch | undefined> => {
      calls.push(`findBranch:${name}`)
      return (options.branches ?? ["main"]).includes(name)
        ? { name, commitSha: "abc", webUrl: undefined }
        : undefined
    },
    compareRefs: async (_repository, base, head) => {
      calls.push(`compare:${base}...${head}`)
      if (options.failCompare === true) throw new Error("通信に失敗")
      return comparison(options.total ?? 2)
    },
  }
  return { value, calls }
}

describe("describeDiffStatus", () => {
  it("状態の短い語を表に持ち、比較できないときだけ理由を括弧で足す", () => {
    expect(DIFF_STATUS_LABEL).toEqual({
      changed: "差分あり",
      unchanged: "差分なし",
      unavailable: "比較できない",
    })
    const unavailable: DiffRow = {
      status: "unavailable",
      repository,
      base: undefined,
      head: undefined,
      reason: "タグがありません",
    }
    expect(describeDiffStatus(unavailable)).toBe(
      "比較できない(タグがありません)",
    )
  })
})

describe("computeDiffRow", () => {
  const tags = [tag("v1.0.0"), tag("v1.1.0"), tag("v1.2.0")]

  it("@latest-tag → @default を、タグを1回だけ引いて比較する", async () => {
    const { value, calls } = fakeAdapter({ tags })
    const row = await computeDiffRow(value, repository, "main", LATEST, DEFAULT)

    expect(row).toMatchObject({
      status: "changed",
      base: "v1.2.0",
      head: "main",
    })
    expect(calls).toEqual(["listTags", "compare:v1.2.0...main"])
  })

  it("文字列つきの @latest-tag は、listTags を引かず、文字列ごとに1回だけ絞ったタグを引く", async () => {
    const spec: RefSpec = { kind: "latest-tag", contains: "build" }
    const { value, calls } = fakeAdapter({
      datedTags: [
        datedTag("build-2", "2026-05-01T00:00:00Z"),
        datedTag("build-1", "2026-06-01T00:00:00Z"),
      ],
    })
    const row = await computeDiffRow(value, repository, "main", spec, spec)

    expect(row).toMatchObject({ base: "build-1", head: "build-1" })
    expect(calls).toEqual([
      "listTagsContaining:build",
      "compare:build-1...build-1",
    ])
  })

  it("名前はブランチ名で解決し、タグを引かない", async () => {
    const branch = fakeAdapter({ branches: ["main", "dev"] })
    const row = await computeDiffRow(
      branch.value,
      repository,
      "main",
      { kind: "name", name: "dev" },
      DEFAULT,
    )
    expect(row).toMatchObject({ status: "changed", base: "dev" })
    expect(branch.calls).not.toContain("listTags")
  })

  it("タグだけがある名前は解決できず、ブランチがありませんの理由にする", async () => {
    const byTag = fakeAdapter({ tags })
    const row = await computeDiffRow(
      byTag.value,
      repository,
      "main",
      { kind: "name", name: "v1.0.0" },
      DEFAULT,
    )
    expect(row).toMatchObject({
      status: "unavailable",
      base: undefined,
      head: "main",
      reason: "ブランチがありません: v1.0.0",
    })
    expect(byTag.calls).not.toContain("listTags")
  })

  it("コミットが0件なら差分なし", async () => {
    const { value } = fakeAdapter({ tags, total: 0 })
    const row = await computeDiffRow(value, repository, "main", LATEST, DEFAULT)

    expect(row.status).toBe("unchanged")
    expect(describeDiffStatus(row)).toBe("差分なし")
    expect(isDiffChanged(row)).toBe(false)
  })

  it("タグが無い・1つしか無い・名前が無いときは、比較せず比較できない結果にする", async () => {
    const none = fakeAdapter()
    const noTags = await computeDiffRow(
      none.value,
      repository,
      "main",
      LATEST,
      DEFAULT,
    )
    expect(noTags).toEqual({
      status: "unavailable",
      repository,
      base: undefined,
      head: "main",
      reason: "タグがありません",
    })
    expect(none.calls.some((call) => call.startsWith("compare"))).toBe(false)

    const missing = await computeDiffRow(
      fakeAdapter().value,
      repository,
      "main",
      DEFAULT,
      { kind: "name", name: "ghost" },
    )
    expect(missing).toMatchObject({
      status: "unavailable",
      base: "main",
      head: undefined,
      reason: "ブランチがありません: ghost",
    })
    expect(describeDiffStatus(missing)).toBe(
      "比較できない(ブランチがありません: ghost)",
    )
  })

  it("通信の失敗は結果にせず、そのまま投げる", async () => {
    const { value } = fakeAdapter({ tags, failCompare: true })
    await expect(
      computeDiffRow(value, repository, "main", LATEST, DEFAULT),
    ).rejects.toThrow("通信に失敗")
  })
})
