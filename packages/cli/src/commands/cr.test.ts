import type {
  BulkReport,
  ChangeRequest,
  Namespace,
  RepositoryRef,
  RepositorySummary,
} from "@git-bulk-maestro/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  type ChangeRequestCreateAdapter,
  type ChangeRequestCreateParams,
  runChangeRequestCreate,
} from "./cr"

function namespace(): Namespace {
  return { kind: "organization", path: "acme", label: "Acme" }
}

function repo(name: string): RepositoryRef {
  return { namespace: "acme", name }
}

/** リポジトリ名 → 既定ブランチと、持っているブランチ。 */
interface RepositoryFixture {
  defaultBranch: string
  branches: readonly string[]
  /** ソースがターゲットより先のコミットを持つか。既定は持つ。 */
  ahead?: boolean
  existing?: ChangeRequest
}

function repositoriesReport(
  fixtures: Record<string, RepositoryFixture>,
): BulkReport<RepositorySummary> {
  const outcomes = Object.entries(fixtures).map(([name, fixture]) => ({
    status: "fulfilled" as const,
    repository: repo(name),
    value: {
      repository: repo(name),
      defaultBranch: fixture.defaultBranch,
      webUrl: undefined,
      openChangeRequestCount: 0,
    },
  }))
  return { outcomes, succeeded: outcomes.length, failed: 0 }
}

function makeAdapter(
  fixtures: Record<string, RepositoryFixture>,
): ChangeRequestCreateAdapter {
  return {
    listNamespaces: vi.fn(async () => [namespace()]),
    listRepositories: vi.fn(async () => repositoriesReport(fixtures)),
    findBranch: vi.fn(async (repository: RepositoryRef, name: string) =>
      fixtures[repository.name]?.branches.includes(name)
        ? { name, commitSha: `sha-${name}`, webUrl: undefined }
        : undefined,
    ),
    hasCommitsAhead: vi.fn(
      async (repository: RepositoryRef) =>
        fixtures[repository.name]?.ahead ?? true,
    ),
    findOpenChangeRequest: vi.fn(
      async (repository: RepositoryRef) => fixtures[repository.name]?.existing,
    ),
    createChangeRequest: vi.fn(
      async (_repository: RepositoryRef, request): Promise<ChangeRequest> => ({
        number: 1,
        title: request.title,
        draft: request.draft,
        webUrl: undefined,
      }),
    ),
  }
}

function baseParams(
  overrides: Partial<ChangeRequestCreateParams> = {},
): ChangeRequestCreateParams {
  return {
    namespacePath: "acme",
    reposOption: undefined,
    source: "release/x",
    target: "",
    title: "Release {source} -> {target}",
    description: "{date} は解決しない",
    draft: false,
    json: true,
    dryRun: false,
    yes: false,
    concurrency: 8,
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

function lastLoggedJson(): unknown {
  const output = logSpy.mock.calls.at(-1)?.[0]
  if (typeof output !== "string") {
    throw new Error("console.log に文字列以外が渡されました")
  }
  return JSON.parse(output)
}

const DEFAULTS: Record<string, RepositoryFixture> = {
  widgets: { defaultBranch: "main", branches: ["main", "release/x"] },
  gadgets: { defaultBranch: "develop", branches: ["develop", "release/x"] },
}

describe("runChangeRequestCreate", () => {
  it("--target を省略すると、リポジトリごとのデフォルトブランチへ作る", async () => {
    const adapter = makeAdapter(DEFAULTS)

    const exitCode = await runChangeRequestCreate(adapter, baseParams())

    expect(exitCode).toBe(0)
    expect(adapter.createChangeRequest).toHaveBeenCalledTimes(2)
    expect(adapter.createChangeRequest).toHaveBeenCalledWith(repo("widgets"), {
      source: "release/x",
      target: "main",
      title: "Release release/x -> main",
      description: "{date} は解決しない",
      draft: false,
    })
    expect(adapter.createChangeRequest).toHaveBeenCalledWith(repo("gadgets"), {
      source: "release/x",
      target: "develop",
      title: "Release release/x -> develop",
      description: "{date} は解決しない",
      draft: false,
    })
  })

  it("--target を指定すると全リポジトリで同じターゲットを使う", async () => {
    const adapter = makeAdapter({
      widgets: {
        defaultBranch: "main",
        branches: ["main", "release/x", "stable"],
      },
      gadgets: {
        defaultBranch: "develop",
        branches: ["develop", "release/x", "stable"],
      },
    })

    await runChangeRequestCreate(adapter, baseParams({ target: "stable" }))

    expect(adapter.createChangeRequest).toHaveBeenCalledWith(
      repo("gadgets"),
      expect.objectContaining({ target: "stable" }),
    )
  })

  it("--draft を作成の入力へ渡す", async () => {
    const adapter = makeAdapter(DEFAULTS)

    await runChangeRequestCreate(adapter, baseParams({ draft: true }))

    expect(adapter.createChangeRequest).toHaveBeenCalledWith(
      repo("widgets"),
      expect.objectContaining({ draft: true }),
    )
  })

  it("--dry-run では createChangeRequest を一切呼ばず、結果は null", async () => {
    const adapter = makeAdapter(DEFAULTS)

    const exitCode = await runChangeRequestCreate(
      adapter,
      baseParams({ dryRun: true }),
    )

    expect(exitCode).toBe(0)
    expect(adapter.createChangeRequest).not.toHaveBeenCalled()
    expect(lastLoggedJson()).toMatchObject({
      source: "release/x",
      target: null,
      draft: false,
      result: null,
    })
  })

  it("--json は、プレビューの行に事前チェックと対象の判定を、結果に作成物を持つ", async () => {
    const adapter = makeAdapter({
      ...DEFAULTS,
      orphan: { defaultBranch: "main", branches: ["main"] },
      same: {
        defaultBranch: "release/x",
        branches: ["release/x"],
      },
      stale: {
        defaultBranch: "main",
        branches: ["main", "release/x"],
        ahead: false,
      },
      taken: {
        defaultBranch: "main",
        branches: ["main", "release/x"],
        existing: {
          number: 9,
          title: "Release",
          draft: false,
          webUrl: "https://example.com/9",
        },
      },
    })

    const exitCode = await runChangeRequestCreate(adapter, baseParams())

    expect(exitCode).toBe(0)
    expect(adapter.createChangeRequest).toHaveBeenCalledTimes(2)
    expect(lastLoggedJson()).toMatchObject({
      preview: {
        rows: [
          { repository: repo("widgets"), target: "main", isTarget: true },
          { repository: repo("gadgets"), target: "develop", isTarget: true },
          {
            repository: repo("orphan"),
            isTarget: false,
            precheck: { status: "missing-source-branch" },
          },
          {
            repository: repo("same"),
            isTarget: false,
            precheck: { status: "same-branch" },
          },
          {
            repository: repo("stale"),
            isTarget: false,
            precheck: { status: "no-difference" },
          },
          {
            repository: repo("taken"),
            isTarget: false,
            precheck: { status: "existing-change-request" },
          },
        ],
      },
      result: {
        succeeded: 2,
        failed: 0,
        outcomes: [
          { repository: repo("widgets"), changeRequest: { number: 1 } },
          { repository: repo("gadgets"), changeRequest: { number: 1 } },
        ],
      },
    })
  })

  it("作成が一部で失敗すると終了コード 2 で、他は止めない", async () => {
    const adapter = makeAdapter(DEFAULTS)
    vi.mocked(adapter.createChangeRequest).mockImplementation(
      async (repository, request) => {
        if (repository.name === "gadgets") {
          throw new Error("変更リクエストを作成する権限がありません")
        }
        return {
          number: 3,
          title: request.title,
          draft: request.draft,
          webUrl: "https://example.com/3",
        }
      },
    )

    const exitCode = await runChangeRequestCreate(adapter, baseParams())

    expect(exitCode).toBe(2)
    expect(lastLoggedJson()).toMatchObject({
      result: {
        succeeded: 1,
        failed: 1,
        outcomes: [
          { status: "fulfilled", repository: repo("widgets") },
          {
            status: "rejected",
            repository: repo("gadgets"),
            reason: "変更リクエストを作成する権限がありません",
          },
        ],
      },
    })
  })

  it("全リポジトリが対象外なら、作らずに終了コード 0", async () => {
    const adapter = makeAdapter({
      widgets: { defaultBranch: "main", branches: ["main"] },
    })

    const exitCode = await runChangeRequestCreate(adapter, baseParams())

    expect(exitCode).toBe(0)
    expect(adapter.createChangeRequest).not.toHaveBeenCalled()
  })

  it("タイトルに不明なプレースホルダがあれば、全リポジトリが対象外になる", async () => {
    const adapter = makeAdapter(DEFAULTS)

    await runChangeRequestCreate(
      adapter,
      baseParams({ title: "v{next-patch}" }),
    )

    expect(adapter.createChangeRequest).not.toHaveBeenCalled()
    expect(lastLoggedJson()).toMatchObject({
      preview: {
        rows: [
          { precheck: { status: "cannot-resolve-title" }, isTarget: false },
          { precheck: { status: "cannot-resolve-title" }, isTarget: false },
        ],
      },
    })
  })

  it("表の既存の変更リクエストの行にリンクを出す", async () => {
    const adapter = makeAdapter({
      taken: {
        defaultBranch: "main",
        branches: ["main", "release/x"],
        existing: {
          number: 9,
          title: "Release",
          draft: false,
          webUrl: "https://example.com/9",
        },
      },
    })

    await runChangeRequestCreate(adapter, baseParams({ json: false }))

    const text = logSpy.mock.calls
      .map((args: unknown[]) => args.join(" "))
      .join("\n")
    expect(text).toContain(
      "オープンな変更リクエストが既にあります: #9 (https://example.com/9)",
    )
  })
})
