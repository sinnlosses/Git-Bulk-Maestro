import type {
  BulkReport,
  CiRun,
  Namespace,
  RepositoryRef,
  RepositorySummary,
} from "@git-bulk-maestro/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { exitCodeOf } from "../exitCode"
import {
  type CiRunAdapter,
  type CiRunParams,
  type CiStatusAdapter,
  type CiStatusParams,
  parseCiInputs,
  runCiRun,
  runCiStatus,
} from "./ci"

function repo(name: string): RepositoryRef {
  return { namespace: "acme", name }
}

interface RepositoryFixture {
  defaultBranch: string
  branches: readonly string[]
  workflows?: readonly string[]
  latest?: CiRun
  /** 開始が失敗するリポジトリ。 */
  failsToStart?: boolean
  /** 直近の CiRun の取得が失敗するリポジトリ。 */
  failsToRead?: boolean
}

const SUCCEEDED: CiRun = {
  status: "succeeded",
  webUrl: "https://example.com/runs/1",
}

const FIXTURES: Record<string, RepositoryFixture> = {
  widgets: {
    defaultBranch: "main",
    branches: ["main", "develop"],
    workflows: ["ci.yml"],
    latest: SUCCEEDED,
  },
  gadgets: {
    defaultBranch: "develop",
    branches: ["develop"],
    workflows: ["ci.yml"],
  },
  legacy: { defaultBranch: "main", branches: ["main"], workflows: [] },
}

function makeAdapter(
  fixtures: Record<string, RepositoryFixture> = FIXTURES,
): CiRunAdapter & CiStatusAdapter {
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
    findBranch: vi.fn(async (repository: RepositoryRef, name: string) =>
      fixtures[repository.name]?.branches.includes(name)
        ? { name, commitSha: `sha-${name}`, webUrl: undefined }
        : undefined,
    ),
    findWorkflow: vi.fn(
      async (repository: RepositoryRef, workflow: string) =>
        fixtures[repository.name]?.workflows?.includes(workflow) ?? false,
    ),
    findLatestCiRun: vi.fn(async (repository: RepositoryRef) => {
      const fixture = fixtures[repository.name]
      if (fixture?.failsToRead) throw new Error("取得できません")
      return fixture?.latest
    }),
    startCiRun: vi.fn(async (repository: RepositoryRef, request) => {
      if (fixtures[repository.name]?.failsToStart) {
        throw new Error("CI の実行を開始する権限がありません")
      }
      return {
        ref: request.ref,
        webUrl: `https://example.com/${repository.name}/runs`,
      }
    }),
  }
}

function runParams(overrides: Partial<CiRunParams> = {}): CiRunParams {
  return {
    namespacePath: "acme",
    reposOption: undefined,
    ref: undefined,
    workflow: "ci.yml",
    inputs: [],
    json: true,
    dryRun: false,
    yes: false,
    concurrency: 8,
    ...overrides,
  }
}

function statusParams(overrides: Partial<CiStatusParams> = {}): CiStatusParams {
  return {
    namespacePath: "acme",
    reposOption: undefined,
    concurrency: 8,
    ref: undefined,
    json: true,
    ...overrides,
  }
}

let logSpy: ReturnType<typeof vi.spyOn>
let errorSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined)
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined)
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

describe("parseCiInputs", () => {
  it("最初の = でキーと値に分け、同じキーは後のものを採る", () => {
    expect(parseCiInputs(["A=1", "B=x=y", "A=2", "C="])).toEqual([
      { key: "A", value: "2" },
      { key: "B", value: "x=y" },
      { key: "C", value: "" },
    ])
  })
})

describe("runCiRun", () => {
  it("--ref の省略では各リポジトリのデフォルトブランチで開始する", async () => {
    const adapter = makeAdapter()

    const exitCode = await runCiRun(adapter, "github", runParams())

    expect(exitCode).toBe(0)
    expect(adapter.startCiRun).toHaveBeenCalledTimes(2)
    expect(adapter.startCiRun).toHaveBeenCalledWith(repo("widgets"), {
      ref: "main",
      workflow: "ci.yml",
      inputs: [],
    })
    expect(adapter.startCiRun).toHaveBeenCalledWith(repo("gadgets"), {
      ref: "develop",
      workflow: "ci.yml",
      inputs: [],
    })
  })

  it("ワークフローの入力が要るプラットフォームで --workflow が無ければ、入力の誤りで終了コード 1", async () => {
    const adapter = makeAdapter()

    const exitCode = await exitCodeOf(() =>
      runCiRun(adapter, "github", runParams({ workflow: undefined })),
    )

    expect(exitCode).toBe(1)
    expect(errorSpy.mock.calls.flat().join(" ")).toContain("--workflow")
    expect(adapter.startCiRun).not.toHaveBeenCalled()
  })

  it("ワークフローの入力が要らないプラットフォームでは --workflow が無くても通り、ワークフローを確かめず渡さない", async () => {
    const adapter = makeAdapter()

    const exitCode = await runCiRun(
      adapter,
      "gitlab",
      runParams({ workflow: undefined }),
    )

    expect(exitCode).toBe(0)
    expect(adapter.findWorkflow).not.toHaveBeenCalled()
    expect(adapter.startCiRun).toHaveBeenCalledTimes(3)
    expect(adapter.startCiRun).toHaveBeenCalledWith(repo("legacy"), {
      ref: "main",
      workflow: undefined,
      inputs: [],
    })
  })

  it("--input の = が無い値は、入力の誤りで終了コード 1", async () => {
    const adapter = makeAdapter()

    const exitCode = await exitCodeOf(() =>
      runCiRun(adapter, "github", runParams({ inputs: ["ENV"] })),
    )

    expect(exitCode).toBe(1)
    expect(errorSpy.mock.calls.flat().join(" ")).toContain("KEY=VALUE")
    expect(adapter.startCiRun).not.toHaveBeenCalled()
  })

  it("--input を CiInput として開始に渡す", async () => {
    const adapter = makeAdapter()

    await runCiRun(
      adapter,
      "github",
      runParams({ inputs: ["ENV=stg", "DEBUG=1"], reposOption: "widgets" }),
    )

    expect(adapter.startCiRun).toHaveBeenCalledWith(repo("widgets"), {
      ref: "main",
      workflow: "ci.yml",
      inputs: [
        { key: "ENV", value: "stg" },
        { key: "DEBUG", value: "1" },
      ],
    })
  })

  it("--dry-run は startCiRun を呼ばずに終了コード 0", async () => {
    const adapter = makeAdapter()

    expect(await runCiRun(adapter, "github", runParams({ dryRun: true }))).toBe(
      0,
    )
    expect(adapter.startCiRun).not.toHaveBeenCalled()
  })

  it("--json は、直近の CiRun と事前チェックと、開始した CiRun のリンクを出す", async () => {
    await runCiRun(
      makeAdapter(),
      "github",
      runParams({ ref: "main", inputs: ["ENV=stg"] }),
    )

    expect(lastLoggedJson()).toMatchObject({
      ref: "main",
      workflow: "ci.yml",
      inputs: [{ key: "ENV", value: "stg" }],
      preview: {
        rows: [
          {
            repository: repo("widgets"),
            branch: "main",
            latest: { status: "succeeded", description: "成功" },
            precheck: { status: "clear" },
            isTarget: true,
          },
          {
            repository: repo("gadgets"),
            precheck: { status: "missing-branch" },
            latest: null,
            isTarget: false,
          },
          {
            repository: repo("legacy"),
            precheck: { status: "missing-workflow" },
            isTarget: false,
          },
        ],
      },
      result: {
        succeeded: 1,
        failed: 0,
        outcomes: [
          {
            repository: repo("widgets"),
            ciRun: {
              ref: "main",
              webUrl: "https://example.com/widgets/runs",
            },
          },
        ],
      },
    })
  })

  it("開始に失敗したリポジトリがあれば終了コード 2", async () => {
    const adapter = makeAdapter({
      widgets: { ...FIXTURES.widgets, failsToStart: true } as RepositoryFixture,
    })

    expect(await runCiRun(adapter, "github", runParams())).toBe(2)
  })
})

describe("runCiStatus", () => {
  it("--json は、リポジトリごとの直近の CiRun を出す(実行なしは null)", async () => {
    const exitCode = await runCiStatus(makeAdapter(), statusParams())

    expect(exitCode).toBe(0)
    expect(lastLoggedJson()).toMatchObject({
      succeeded: 3,
      failed: 0,
      repositories: [
        {
          repository: repo("widgets"),
          branch: "main",
          latest: { status: "succeeded", webUrl: SUCCEEDED.webUrl },
        },
        { repository: repo("gadgets"), branch: "develop", latest: null },
        { repository: repo("legacy"), branch: "main", latest: null },
      ],
    })
  })

  it("--ref で見るブランチを決め、表には状態の語とリンクを出す", async () => {
    const adapter = makeAdapter()

    const exitCode = await runCiStatus(
      adapter,
      statusParams({ ref: "main", json: false, reposOption: "widgets" }),
    )

    expect(exitCode).toBe(0)
    expect(adapter.findLatestCiRun).toHaveBeenCalledWith(
      repo("widgets"),
      "main",
    )
    const printed = logSpy.mock.calls.map((args: unknown[]) => args.join(" "))
    expect(printed.join("\n")).toContain("成功")
    expect(printed.join("\n")).toContain(SUCCEEDED.webUrl)
  })

  it("取得に失敗したリポジトリは失敗として残り、終了コード 2", async () => {
    const adapter = makeAdapter({
      widgets: { ...FIXTURES.widgets, failsToRead: true } as RepositoryFixture,
    })

    expect(await runCiStatus(adapter, statusParams())).toBe(2)
    expect(lastLoggedJson()).toMatchObject({
      failed: 1,
      repositories: [{ status: "rejected", repository: repo("widgets") }],
    })
  })
})
