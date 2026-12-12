import type { RepositoryRef } from "@git-bulk-maestro/core"
import { describe, expect, it, vi } from "vitest"
import {
  captureConsole,
  namespace,
  repo,
  repositoriesReport,
} from "../testFixtures"
import {
  type DefaultBranchSetAdapter,
  type DefaultBranchSetParams,
  runDefaultBranchSet,
} from "./default-branch"

interface RepositoryFixture {
  defaultBranch: string
  branches: readonly string[]
  /** 変更が失敗するリポジトリ。 */
  failsToChange?: boolean
}

const FIXTURES: Record<string, RepositoryFixture> = {
  widgets: { defaultBranch: "master", branches: ["master", "main"] },
  gadgets: { defaultBranch: "main", branches: ["main"] },
  legacy: { defaultBranch: "master", branches: ["master"] },
}

function makeAdapter(
  fixtures: Record<string, RepositoryFixture> = FIXTURES,
): DefaultBranchSetAdapter {
  const report = repositoriesReport(
    Object.keys(fixtures),
    (name) => fixtures[name]?.defaultBranch ?? "main",
  )
  return {
    listNamespaces: vi.fn(async () => [namespace()]),
    listRepositories: vi.fn(async () => report),
    findBranch: vi.fn(async (repository: RepositoryRef, name: string) =>
      fixtures[repository.name]?.branches.includes(name)
        ? { name, commitSha: `sha-${name}`, webUrl: undefined }
        : undefined,
    ),
    setDefaultBranch: vi.fn(async (repository: RepositoryRef, name: string) => {
      if (fixtures[repository.name]?.failsToChange) {
        throw new Error("デフォルトブランチを変更する権限がありません")
      }
      return name
    }),
  }
}

function baseParams(
  overrides: Partial<DefaultBranchSetParams> = {},
): DefaultBranchSetParams {
  return {
    namespacePath: "acme",
    reposOption: undefined,
    branch: "main",
    json: true,
    dryRun: false,
    yes: true,
    concurrency: 8,
    ...overrides,
  }
}

const out = captureConsole()
const { loggedText, lastLoggedJson } = out

describe("runDefaultBranchSet", () => {
  it("--yes なしでは、プレビューを出して実行せず、--yes が要ることを標準エラーに出して終了コード 1", async () => {
    const adapter = makeAdapter()

    const exitCode = await runDefaultBranchSet(
      adapter,
      baseParams({ yes: false, json: false }),
    )

    expect(exitCode).toBe(1)
    expect(adapter.setDefaultBranch).not.toHaveBeenCalled()
    expect(loggedText()).toContain("master → main")
    expect(out.error.mock.calls.flat().join(" ")).toContain("--yes")
  })

  it("--dry-run は --yes なしで終了コード 0、--yes 付きでも実行しない", async () => {
    const withoutYes = makeAdapter()
    expect(
      await runDefaultBranchSet(
        withoutYes,
        baseParams({ dryRun: true, yes: false }),
      ),
    ).toBe(0)
    expect(withoutYes.setDefaultBranch).not.toHaveBeenCalled()

    const withYes = makeAdapter()
    expect(
      await runDefaultBranchSet(
        withYes,
        baseParams({ dryRun: true, yes: true }),
      ),
    ).toBe(0)
    expect(withYes.setDefaultBranch).not.toHaveBeenCalled()
  })

  it("--yes では、事前チェックを通ったリポジトリだけを変更する", async () => {
    const adapter = makeAdapter()

    const exitCode = await runDefaultBranchSet(adapter, baseParams())

    expect(exitCode).toBe(0)
    expect(adapter.setDefaultBranch).toHaveBeenCalledTimes(1)
    expect(adapter.setDefaultBranch).toHaveBeenCalledWith(
      repo("widgets"),
      "main",
    )
  })

  it("変更に失敗したリポジトリがあれば終了コード 2", async () => {
    const adapter = makeAdapter({
      widgets: {
        defaultBranch: "master",
        branches: ["master", "main"],
        failsToChange: true,
      },
    })

    expect(await runDefaultBranchSet(adapter, baseParams())).toBe(2)
  })

  it("--json は、事前チェックと変更前後のデフォルトブランチを出す", async () => {
    await runDefaultBranchSet(makeAdapter(), baseParams())

    expect(lastLoggedJson()).toMatchObject({
      branch: "main",
      preview: {
        rows: [
          {
            repository: repo("widgets"),
            current: "master",
            precheck: { status: "clear" },
            isTarget: true,
          },
          {
            repository: repo("gadgets"),
            precheck: { status: "already-default" },
            isTarget: false,
          },
          {
            repository: repo("legacy"),
            precheck: { status: "missing-branch" },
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
            change: { previous: "master", current: "main" },
          },
        ],
      },
    })
  })

  it("--repos で絞ったリポジトリだけを対象にする", async () => {
    const adapter = makeAdapter()

    await runDefaultBranchSet(adapter, baseParams({ reposOption: "gadgets" }))

    expect(adapter.setDefaultBranch).not.toHaveBeenCalled()
    expect(adapter.findBranch).not.toHaveBeenCalled()
  })
})
