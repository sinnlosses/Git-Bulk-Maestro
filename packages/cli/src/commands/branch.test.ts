import type {
  Branch,
  BulkReport,
  Namespace,
  RepositoryRef,
  RepositorySummary,
} from "@git-bulk-maestro/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  type BranchCreateAdapter,
  type BranchCreateParams,
  runBranchCreate,
} from "./branch"

function namespace(): Namespace {
  return { kind: "organization", path: "acme", label: "Acme" }
}

function repo(name: string): RepositoryRef {
  return { namespace: "acme", name }
}

function branch(name: string): Branch {
  return { name, commitSha: `sha-${name}`, webUrl: undefined }
}

function repositoriesReport(
  names: readonly string[],
): BulkReport<RepositorySummary> {
  const outcomes = names.map((name) => ({
    status: "fulfilled" as const,
    repository: repo(name),
    value: {
      repository: repo(name),
      defaultBranch: "main",
      openChangeRequestCount: 0,
    },
  }))
  return { outcomes, succeeded: outcomes.length, failed: 0 }
}

// リポジトリ名ごとに存在するブランチ名を渡す。
function makeAdapter(
  branchesByRepository: Record<string, readonly string[]>,
): BranchCreateAdapter {
  return {
    listNamespaces: vi.fn(async () => [namespace()]),
    listRepositories: vi.fn(async () =>
      repositoriesReport(Object.keys(branchesByRepository)),
    ),
    findBranch: vi.fn(async (repository: RepositoryRef, name: string) =>
      branchesByRepository[repository.name]?.includes(name)
        ? branch(name)
        : undefined,
    ),
    createBranch: vi.fn(async (_repository: RepositoryRef, name: string) =>
      branch(name),
    ),
  }
}

function baseParams(
  overrides: Partial<BranchCreateParams> = {},
): BranchCreateParams {
  return {
    namespacePath: "acme",
    reposOption: undefined,
    source: "main",
    pattern: "feature/{repo}",
    json: true,
    dryRun: false,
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

describe("runBranchCreate", () => {
  it("--dry-run では createBranch を一切呼ばない", async () => {
    const adapter = makeAdapter({ widgets: ["main"] })

    await runBranchCreate(adapter, baseParams({ dryRun: true }))

    expect(adapter.createBranch).not.toHaveBeenCalled()
    expect(lastLoggedJson()).toMatchObject({ source: "main", result: null })
  })

  it("事前チェックを通ったリポジトリだけに、解決済みの名前で作る", async () => {
    const adapter = makeAdapter({
      widgets: ["main"],
      // 元ブランチが無い
      gadgets: ["develop"],
      // 同名のブランチがすでにある
      gizmos: ["main", "feature/gizmos"],
    })

    await runBranchCreate(adapter, baseParams())

    expect(adapter.createBranch).toHaveBeenCalledTimes(1)
    expect(adapter.createBranch).toHaveBeenCalledWith(
      repo("widgets"),
      "feature/widgets",
      "main",
    )

    const parsed = lastLoggedJson()
    expect(parsed).toMatchObject({
      preview: {
        rows: [
          { repository: repo("widgets"), isTarget: true },
          {
            repository: repo("gadgets"),
            isTarget: false,
            precheck: { status: "missing-source-branch" },
          },
          {
            repository: repo("gizmos"),
            isTarget: false,
            precheck: { status: "duplicate-branch-name" },
          },
        ],
      },
      result: { succeeded: 1, failed: 0 },
    })
  })

  it("作成の失敗はリポジトリごとの理由として残し、他を止めない", async () => {
    const adapter = makeAdapter({ widgets: ["main"], gadgets: ["main"] })
    vi.mocked(adapter.createBranch).mockImplementation(
      async (repository, name) => {
        if (repository.name === "gadgets") {
          throw new Error("ブランチを作成する権限がありません")
        }
        return branch(name)
      },
    )

    await runBranchCreate(adapter, baseParams())

    expect(lastLoggedJson()).toMatchObject({
      result: {
        succeeded: 1,
        failed: 1,
        outcomes: [
          { status: "fulfilled", repository: repo("widgets") },
          {
            status: "rejected",
            repository: repo("gadgets"),
            reason: "ブランチを作成する権限がありません",
          },
        ],
      },
    })
  })

  it("採番のプレースホルダは解決できず対象外になる", async () => {
    const adapter = makeAdapter({ widgets: ["main"] })

    await runBranchCreate(adapter, baseParams({ pattern: "v{next-patch}" }))

    expect(adapter.createBranch).not.toHaveBeenCalled()
    expect(lastLoggedJson()).toMatchObject({
      preview: {
        rows: [
          { precheck: { status: "cannot-resolve-name" }, isTarget: false },
        ],
      },
    })
  })
})
