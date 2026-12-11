import type {
  Branch,
  BulkReport,
  Namespace,
  RefList,
  RepositoryRef,
  RepositorySummary,
  Tag,
} from "@git-bulk-maestro/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { exitCodeOf } from "../exitCode"
import {
  type RefSearchAdapter,
  type RefSearchParams,
  runRefSearch,
} from "./ref"

function repo(name: string): RepositoryRef {
  return { namespace: "acme", name }
}

function branch(name: string): Branch {
  return { name, commitSha: "b".repeat(40), webUrl: `https://x/tree/${name}` }
}

function tag(name: string): Tag {
  return { name, commitSha: "a".repeat(40), webUrl: `https://x/tree/${name}` }
}

interface Fixture {
  branches: RefList<Branch>
  tags: RefList<Tag>
  fails?: boolean
}

const FIXTURES: Record<string, Fixture> = {
  widgets: {
    branches: { refs: [branch("main"), branch("release/1")], truncated: false },
    tags: { refs: [tag("v1.0.0")], truncated: false },
  },
  gadgets: {
    branches: { refs: [branch("main")], truncated: false },
    tags: { refs: [tag("Release-2")], truncated: true },
  },
  empty: {
    branches: { refs: [branch("main")], truncated: false },
    tags: { refs: [], truncated: false },
  },
}

function makeAdapter(fixtures: Record<string, Fixture> = FIXTURES) {
  const outcomes = Object.keys(fixtures).map((name) => ({
    status: "fulfilled" as const,
    repository: repo(name),
    value: {
      repository: repo(name),
      defaultBranch: "main",
      webUrl: undefined,
      openChangeRequestCount: 0,
    },
  }))
  const report: BulkReport<RepositorySummary> = {
    outcomes,
    succeeded: outcomes.length,
    failed: 0,
  }
  const namespace: Namespace = {
    kind: "organization",
    path: "acme",
    label: "Acme",
  }
  const lookup = (repository: RepositoryRef): Fixture => {
    const fixture = fixtures[repository.name]
    if (fixture === undefined || fixture.fails)
      throw new Error("取得できません")
    return fixture
  }
  return {
    listNamespaces: vi.fn(async () => [namespace]),
    listRepositories: vi.fn(async () => report),
    listBranches: vi.fn(
      async (repository: RepositoryRef) => lookup(repository).branches,
    ),
    listAllTags: vi.fn(
      async (repository: RepositoryRef) => lookup(repository).tags,
    ),
  } satisfies RefSearchAdapter
}

function params(overrides: Partial<RefSearchParams> = {}): RefSearchParams {
  return {
    namespacePath: "acme",
    reposOption: undefined,
    concurrency: 8,
    query: "release",
    type: undefined,
    regex: false,
    json: true,
    ...overrides,
  }
}

let logSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined)
  vi.spyOn(console, "error").mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

function printed(): string {
  return logSpy.mock.calls.map((args: unknown[]) => args.join(" ")).join("\n")
}

function lastLoggedJson(): unknown {
  const output = logSpy.mock.calls.at(-1)?.[0]
  if (typeof output !== "string") {
    throw new Error("console.log に文字列以外が渡されました")
  }
  return JSON.parse(output)
}

describe("runRefSearch", () => {
  it("既定は部分一致(大文字と小文字を区別しない)で、ブランチとタグの両方を引く", async () => {
    const adapter = makeAdapter()

    expect(await runRefSearch(adapter, params())).toBe(0)
    expect(adapter.listBranches).toHaveBeenCalled()
    expect(adapter.listAllTags).toHaveBeenCalled()
    expect(lastLoggedJson()).toMatchObject({
      query: "release",
      type: "all",
      regex: false,
      succeeded: 3,
      failed: 0,
      repositories: [
        {
          repository: repo("widgets"),
          state: "matched",
          truncated: false,
          matches: [
            {
              kind: "branch",
              name: "release/1",
              webUrl: "https://x/tree/release/1",
            },
          ],
        },
        {
          repository: repo("gadgets"),
          state: "matched",
          truncated: true,
          matches: [{ kind: "tag", name: "Release-2" }],
        },
        { repository: repo("empty"), state: "unmatched", matches: [] },
      ],
    })
  })

  it("--type はもう一方の一覧を取得しない", async () => {
    const branchOnly = makeAdapter()
    await runRefSearch(branchOnly, params({ type: "branch" }))
    expect(branchOnly.listAllTags).not.toHaveBeenCalled()

    const tagOnly = makeAdapter()
    await runRefSearch(tagOnly, params({ type: "tag" }))
    expect(tagOnly.listBranches).not.toHaveBeenCalled()
  })

  it("--regex は JavaScript の正規表現で照合する", async () => {
    await runRefSearch(makeAdapter(), params({ query: "^v\\d", regex: true }))

    expect(lastLoggedJson()).toMatchObject({
      regex: true,
      repositories: [
        { repository: repo("widgets"), matches: [{ name: "v1.0.0" }] },
        { repository: repo("gadgets"), state: "unmatched" },
        { repository: repo("empty"), state: "unmatched" },
      ],
    })
  })

  it("--repos で対象を絞る", async () => {
    await runRefSearch(makeAdapter(), params({ reposOption: "gadgets" }))

    expect(lastLoggedJson()).toMatchObject({
      repositories: [{ repository: repo("gadgets") }],
    })
  })

  it("表は、リポジトリごとにまとめ、一致なしも1行残し、上限に達したことを注記する", async () => {
    expect(await runRefSearch(makeAdapter(), params({ json: false }))).toBe(0)

    const output = printed()
    expect(output).toContain("取得中...")
    expect(output).toContain("acme/widgets")
    expect(output).toContain("release/1")
    expect(output).toContain("bbbbbbb")
    expect(output).toContain("一致あり(上限 1000 件に達したため一部のみ)")
    expect(output).toMatch(/acme\/empty\s+一致なし/)
    expect(output).toContain("成功: 3 件 / 失敗: 0 件")
  })

  it("不正な正規表現・空の検索語・不正な種別は、一覧を取らずに終了コード 1", async () => {
    const adapter = makeAdapter()

    expect(
      await exitCodeOf(() =>
        runRefSearch(adapter, params({ query: "(", regex: true })),
      ),
    ).toBe(1)
    expect(
      await exitCodeOf(() => runRefSearch(adapter, params({ query: "" }))),
    ).toBe(1)
    expect(
      await exitCodeOf(() =>
        runRefSearch(adapter, params({ type: "branches" })),
      ),
    ).toBe(1)
    expect(adapter.listNamespaces).not.toHaveBeenCalled()
    expect(adapter.listBranches).not.toHaveBeenCalled()
    expect(adapter.listAllTags).not.toHaveBeenCalled()
  })

  it("一致なしは終了コード 0、取得の失敗(rejected)は 2", async () => {
    expect(await runRefSearch(makeAdapter(), params({ query: "zzz" }))).toBe(0)

    const adapter = makeAdapter({
      ...FIXTURES,
      widgets: { ...(FIXTURES.widgets as Fixture), fails: true },
    })
    expect(await runRefSearch(adapter, params())).toBe(2)
    expect(lastLoggedJson()).toMatchObject({
      failed: 1,
      repositories: expect.arrayContaining([
        expect.objectContaining({
          status: "rejected",
          repository: repo("widgets"),
          reason: "取得できません",
        }),
      ]),
    })
  })
})
