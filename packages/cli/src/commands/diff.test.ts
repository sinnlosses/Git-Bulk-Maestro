import type {
  BulkReport,
  Comparison,
  Namespace,
  RepositoryRef,
  RepositorySummary,
  Tag,
} from "@git-bulk-maestro/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { exitCodeOf } from "../exitCode"
import { type DiffAdapter, type DiffParams, runDiff } from "./diff"

function repo(name: string): RepositoryRef {
  return { namespace: "acme", name }
}

function tag(name: string): Tag {
  return { name, commitSha: "abc", webUrl: undefined }
}

interface RepositoryFixture {
  tags: Tag[]
  /** 比較先にあって比較元に無いコミットの数。 */
  total: number
  failsToCompare?: boolean
}

const FIXTURES: Record<string, RepositoryFixture> = {
  widgets: { tags: [tag("v1.0.0"), tag("v1.1.0")], total: 2 },
  gadgets: { tags: [tag("v2.0.0")], total: 0 },
  fresh: { tags: [], total: 0 },
}

function comparisonOf(repository: RepositoryRef, total: number): Comparison {
  return {
    total,
    commits: Array.from({ length: total }, (_, index) => ({
      sha: `${repository.name}-sha${index}`,
      title: `Change ${index}`,
      author: "alice",
      committedAt: "2026-01-01T00:00:00Z",
      webUrl: undefined,
    })),
    webUrl: `https://example.com/${repository.name}/compare`,
  }
}

function makeAdapter(
  fixtures: Record<string, RepositoryFixture> = FIXTURES,
): DiffAdapter {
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
  return {
    listNamespaces: vi.fn(async () => [namespace]),
    listRepositories: vi.fn(async () => report),
    listTags: vi.fn(async (repository: RepositoryRef) => [
      ...(fixtures[repository.name]?.tags ?? []),
    ]),
    findBranch: vi.fn(async (_repository: RepositoryRef, name: string) =>
      name === "main" || name === "develop"
        ? { name, commitSha: "sha", webUrl: undefined }
        : undefined,
    ),
    compareRefs: vi.fn(
      async (repository: RepositoryRef, _base: string, _head: string) => {
        const fixture = fixtures[repository.name]
        if (fixture === undefined || fixture.failsToCompare) {
          throw new Error("比較できません")
        }
        return comparisonOf(repository, fixture.total)
      },
    ),
  }
}

function params(overrides: Partial<DiffParams> = {}): DiffParams {
  return {
    namespacePath: "acme",
    reposOption: undefined,
    concurrency: 8,
    base: undefined,
    head: undefined,
    format: undefined,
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

describe("runDiff", () => {
  it("既定は @latest-tag → @default で、未リリースの変更を出す", async () => {
    const adapter = makeAdapter()

    expect(await runDiff(adapter, params())).toBe(0)
    expect(adapter.compareRefs).toHaveBeenCalledWith(
      repo("widgets"),
      "v1.1.0",
      "main",
    )
    expect(lastLoggedJson()).toMatchObject({
      base: "@latest-tag",
      head: "@default",
      succeeded: 3,
      failed: 0,
      repositories: [
        {
          repository: repo("widgets"),
          base: "v1.1.0",
          head: "main",
          state: "changed",
          reason: null,
          total: 2,
          webUrl: "https://example.com/widgets/compare",
        },
        { repository: repo("gadgets"), state: "unchanged", total: 0 },
        {
          repository: repo("fresh"),
          base: null,
          head: "main",
          state: "unavailable",
          reason: "タグがありません",
        },
      ],
    })
  })

  it("--base と --head で指定を変える", async () => {
    const adapter = makeAdapter()

    await runDiff(
      adapter,
      params({
        base: "@previous-tag",
        head: "@latest-tag",
        reposOption: "widgets",
      }),
    )

    expect(adapter.compareRefs).toHaveBeenCalledWith(
      repo("widgets"),
      "v1.0.0",
      "v1.1.0",
    )
  })

  it("--format table は、表と成否の件数を出す", async () => {
    expect(await runDiff(makeAdapter(), params({ json: false }))).toBe(0)

    const output = printed()
    expect(output).toContain("取得中...")
    expect(output).toContain("acme/widgets")
    expect(output).toContain("v1.1.0 → main")
    expect(output).toContain("比較できない(タグがありません)")
    expect(output).toContain("成功: 3 件 / 失敗: 0 件")
  })

  it("--format markdown と csv は、組み立てた文字列だけを出す", async () => {
    await runDiff(makeAdapter(), params({ json: false, format: "markdown" }))
    expect(logSpy).toHaveBeenCalledTimes(1)
    expect(printed()).toContain("## acme/widgets")

    logSpy.mockClear()
    await runDiff(makeAdapter(), params({ json: false, format: "csv" }))
    expect(logSpy).toHaveBeenCalledTimes(1)
    expect(printed()).toContain("acme/widgets,v1.1.0,main,widgets-sha0")
  })

  it("--json と --format の同時指定、未知の形式、不正な ref は入力の誤り(終了コード 1)", async () => {
    const adapter = makeAdapter()

    expect(
      await exitCodeOf(() => runDiff(adapter, params({ format: "csv" }))),
    ).toBe(1)
    expect(
      await exitCodeOf(() =>
        runDiff(adapter, params({ json: false, format: "xml" })),
      ),
    ).toBe(1)
    expect(
      await exitCodeOf(() => runDiff(adapter, params({ base: "@oldest" }))),
    ).toBe(1)
    expect(adapter.listNamespaces).not.toHaveBeenCalled()
  })

  it("比較できない行は終了コード 0、取得の失敗(rejected)は 2", async () => {
    expect(await runDiff(makeAdapter(), params())).toBe(0)

    const adapter = makeAdapter({
      ...FIXTURES,
      widgets: {
        ...FIXTURES.widgets,
        failsToCompare: true,
      } as RepositoryFixture,
    })
    expect(await runDiff(adapter, params())).toBe(2)
    expect(lastLoggedJson()).toMatchObject({
      failed: 1,
      repositories: expect.arrayContaining([
        expect.objectContaining({
          status: "rejected",
          repository: repo("widgets"),
          reason: "比較できません",
        }),
      ]),
    })
  })
})
