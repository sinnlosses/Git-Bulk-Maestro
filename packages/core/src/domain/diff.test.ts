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
import type { Branch, Comparison, Tag } from "./types"

const repository = { namespace: "acme", name: "widgets" }

function tag(name: string): Tag {
  return { name, commitSha: "deadbeef", webUrl: undefined }
}

const DEFAULT: RefSpec = { kind: "default" }
const LATEST: RefSpec = { kind: "latest-tag" }
const PREVIOUS: RefSpec = { kind: "previous-tag" }

describe("parseRefSpec", () => {
  it("4種類の指定を解釈する", () => {
    expect(parseRefSpec("@default")).toEqual({ status: "valid", spec: DEFAULT })
    expect(parseRefSpec("@latest-tag")).toEqual({
      status: "valid",
      spec: LATEST,
    })
    expect(parseRefSpec("@previous-tag")).toEqual({
      status: "valid",
      spec: PREVIOUS,
    })
    expect(parseRefSpec(" release/1 ")).toEqual({
      status: "valid",
      spec: { kind: "name", name: "release/1" },
    })
  })

  it("空文字と未知の @ 指定は入力の誤り", () => {
    expect(parseRefSpec("  ").status).toBe("invalid")
    expect(parseRefSpec("@latest").status).toBe("invalid")
  })

  it("describeRefSpec は入力と同じ表記に戻す", () => {
    for (const text of ["@default", "@latest-tag", "@previous-tag", "main"]) {
      const parsed = parseRefSpec(text)
      if (parsed.status !== "valid") throw new Error("解釈できる")
      expect(describeRefSpec(parsed.spec)).toBe(text)
    }
  })
})

describe("resolveRef", () => {
  const tags = [tag("v1.0.0"), tag("v1.2.0"), tag("v1.1.0")]
  const context = { defaultBranch: "trunk", tags, branchExists: false }

  it("@default は既定のブランチ", () => {
    expect(resolveRef(DEFAULT, context)).toEqual({
      status: "resolved",
      name: "trunk",
    })
  })

  it("@latest-tag と @previous-tag は大きいほうから1番目と2番目", () => {
    expect(resolveRef(LATEST, context)).toEqual({
      status: "resolved",
      name: "v1.2.0",
    })
    expect(resolveRef(PREVIOUS, context)).toEqual({
      status: "resolved",
      name: "v1.1.0",
    })
  })

  it("名前は、ブランチがあるか同名のタグがあれば解決し、どちらも無ければ解決できない", () => {
    const spec = (name: string): RefSpec => ({ kind: "name", name })
    expect(resolveRef(spec("dev"), { ...context, branchExists: true })).toEqual(
      { status: "resolved", name: "dev" },
    )
    expect(resolveRef(spec("v1.0.0"), context)).toEqual({
      status: "resolved",
      name: "v1.0.0",
    })
    expect(resolveRef(spec("nope"), context)).toEqual({
      status: "unresolvable",
      reason: "ref がありません: nope",
    })
  })

  it.each([
    { label: "@latest-tag", spec: LATEST },
    { label: "@previous-tag", spec: PREVIOUS },
  ])("タグが無ければ、$label は解決できない", ({ spec }) => {
    expect(resolveRef(spec, { ...context, tags: [] })).toEqual({
      status: "unresolvable",
      reason: "タグがありません",
    })
  })

  it("タグが1つなら、@latest-tag は解決し @previous-tag は解決できない", () => {
    const single = { ...context, tags: [tag("v1.0.0")] }
    expect(resolveRef(LATEST, single).status).toBe("resolved")
    expect(resolveRef(PREVIOUS, single)).toEqual({
      status: "unresolvable",
      reason: "タグが1つしかありません",
    })
  })

  it.each([
    { label: "@latest-tag", spec: LATEST, names: ["stable", "nightly"] },
    { label: "@previous-tag", spec: PREVIOUS, names: ["stable", "nightly"] },
    { label: "@latest-tag", spec: LATEST, names: ["v1.0.0-rc.1"] },
    { label: "@previous-tag", spec: PREVIOUS, names: ["v1.0.0-rc.1"] },
  ])(
    "基準を満たすタグが無ければ、$label はその旨の理由で解決できない($names)",
    ({ spec, names }) => {
      expect(resolveRef(spec, { ...context, tags: names.map(tag) })).toEqual({
        status: "unresolvable",
        reason: "プレリリースでない semver のタグがありません",
      })
    },
  )

  it("@previous-tag は、タグが2つ以上あり基準を満たすタグが1つだけならその旨の理由で解決できない", () => {
    const one = { ...context, tags: [tag("v1.0.0"), tag("stable")] }
    expect(resolveRef(LATEST, one).status).toBe("resolved")
    expect(resolveRef(PREVIOUS, one)).toEqual({
      status: "unresolvable",
      reason: "プレリリースでない semver のタグが1つしかありません",
    })
  })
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
    branches?: string[]
    total?: number
    failCompare?: boolean
  } = {},
) {
  const calls: string[] = []
  const value: Pick<
    PlatformAdapter,
    "listTags" | "findBranch" | "compareRefs"
  > = {
    listTags: async () => {
      calls.push("listTags")
      return options.tags ?? []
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

  it("@previous-tag → @latest-tag を解決する", async () => {
    const { value, calls } = fakeAdapter({ tags })
    const row = await computeDiffRow(
      value,
      repository,
      "main",
      PREVIOUS,
      LATEST,
    )

    expect(row).toMatchObject({ base: "v1.1.0", head: "v1.2.0" })
    expect(calls.filter((call) => call === "listTags")).toHaveLength(1)
  })

  it("名前はブランチ名でもタグ名でも解決でき、ブランチがあればタグを引かない", async () => {
    const branch = fakeAdapter({ branches: ["main", "dev"] })
    await computeDiffRow(
      branch.value,
      repository,
      "main",
      { kind: "name", name: "dev" },
      DEFAULT,
    )
    expect(branch.calls).not.toContain("listTags")

    const byTag = fakeAdapter({ tags })
    const row = await computeDiffRow(
      byTag.value,
      repository,
      "main",
      { kind: "name", name: "v1.0.0" },
      DEFAULT,
    )
    expect(row).toMatchObject({ status: "changed", base: "v1.0.0" })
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

    const one = fakeAdapter({ tags: [tag("v1.0.0")] })
    const single = await computeDiffRow(
      one.value,
      repository,
      "main",
      PREVIOUS,
      LATEST,
    )
    expect(single).toMatchObject({
      status: "unavailable",
      reason: "タグが1つしかありません",
    })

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
      reason: "ref がありません: ghost",
    })
    expect(describeDiffStatus(missing)).toBe(
      "比較できない(ref がありません: ghost)",
    )
  })

  it("通信の失敗は結果にせず、そのまま投げる", async () => {
    const { value } = fakeAdapter({ tags, failCompare: true })
    await expect(
      computeDiffRow(value, repository, "main", LATEST, DEFAULT),
    ).rejects.toThrow("通信に失敗")
  })
})
