import type {
  BulkReport,
  CiRun,
  Namespace,
  RepositoryRef,
  RepositorySummary,
  Tag,
} from "@git-bulk-maestro/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { type RepoListParams, runRepoList } from "./repo"

type RepoListAdapter = Parameters<typeof runRepoList>[0]

function namespace(): Namespace {
  return { kind: "organization", path: "acme", label: "Acme" }
}

function repo(name: string): RepositoryRef {
  return { namespace: "acme", name }
}

function tag(name: string): Tag {
  return { name, commitSha: `sha-${name}`, webUrl: `https://git.test/${name}` }
}

const SUCCEEDED: CiRun = {
  status: "succeeded",
  webUrl: "https://git.test/runs/1",
}

function summary(name: string): RepositorySummary {
  return {
    repository: repo(name),
    defaultBranch: "main",
    webUrl: `https://git.test/acme/${name}`,
    openChangeRequestCount: 2,
  }
}

function report(
  names: readonly string[],
  rejected: readonly string[] = [],
): BulkReport<RepositorySummary> {
  return {
    outcomes: [
      ...names.map((name) => ({
        status: "fulfilled" as const,
        repository: repo(name),
        value: summary(name),
      })),
      ...rejected.map((name) => ({
        status: "rejected" as const,
        repository: repo(name),
        reason: "一覧の取得に失敗",
      })),
    ],
    succeeded: names.length,
    failed: rejected.length,
  }
}

interface AdapterOptions {
  names?: readonly string[]
  rejected?: readonly string[]
  tags?: (repository: RepositoryRef) => Promise<Tag[]>
  ci?: (repository: RepositoryRef) => Promise<CiRun | undefined>
}

function makeAdapter(options: AdapterOptions = {}): RepoListAdapter {
  return {
    listNamespaces: vi.fn(async () => [namespace()]),
    listRepositories: vi.fn(async () =>
      report(options.names ?? ["widgets"], options.rejected),
    ),
    listTags: vi.fn(
      options.tags ?? (async () => [tag("v1.0.0"), tag("v1.2.0")]),
    ),
    findLatestCiRun: vi.fn(options.ci ?? (async () => SUCCEEDED)),
  }
}

function params(overrides: Partial<RepoListParams> = {}): RepoListParams {
  return {
    namespacePath: "acme",
    reposOption: undefined,
    json: false,
    ...overrides,
  }
}

let logSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

function printed(): string {
  return logSpy.mock.calls.map((call: unknown[]) => String(call[0])).join("\n")
}

function lastLoggedJson(): {
  succeeded: number
  failed: number
  repositories: Record<string, unknown>[]
} {
  const output = logSpy.mock.calls.at(-1)?.[0]
  if (typeof output !== "string") throw new Error("JSON が出力されていない")
  return JSON.parse(output)
}

function rowOf(name: string): string {
  const row = printed()
    .split("\n")
    .find((line) => line.startsWith(`acme/${name} `))
  if (row === undefined) throw new Error(`${name} の行が無い`)
  return row.trimEnd()
}

describe("runRepoList の表", () => {
  it("リポジトリ・デフォルトブランチ・最新タグ・未対応の件数・直近の CI の列を出し、リンクは出さない", async () => {
    const code = await runRepoList(makeAdapter(), "github", params())

    expect(code).toBe(0)
    const lines = printed().split("\n")
    expect(lines).toContain("取得中...")
    const header = lines.find((line) => line.startsWith("リポジトリ"))
    expect(header).toMatch(
      /^リポジトリ +デフォルトブランチ +最新タグ +未対応のプルリクエスト +直近のワークフロー実行$/,
    )
    expect(rowOf("widgets").split(/ {2,}/)).toEqual([
      "acme/widgets",
      "main",
      "v1.2.0",
      "2",
      "成功",
    ])
    expect(printed()).not.toContain("https://")
    expect(printed()).toContain("成功: 1 件 / 失敗: 0 件")
  })

  it("semver のタグが無ければ「なし」、CiRun が無ければ「実行なし」", async () => {
    const adapter = makeAdapter({
      tags: async () => [tag("nightly")],
      ci: async () => undefined,
    })

    const code = await runRepoList(adapter, "github", params())

    expect(code).toBe(0)
    expect(rowOf("widgets").split(/ {2,}/)).toEqual([
      "acme/widgets",
      "main",
      "なし",
      "2",
      "実行なし",
    ])
  })

  it("タグ一覧だけ失敗すると、その列に理由を出し、CI の列は出して終了コード 2、失敗に数える", async () => {
    const adapter = makeAdapter({
      names: ["widgets", "gadgets"],
      tags: async (repository) => {
        if (repository.name === "widgets") throw new Error("タグ一覧が失敗")
        return [tag("v1.0.0")]
      },
    })

    const code = await runRepoList(adapter, "github", params())

    expect(code).toBe(2)
    expect(rowOf("widgets")).toContain("取得失敗: タグ一覧が失敗")
    expect(rowOf("widgets")).toContain("成功")
    expect(rowOf("gadgets")).toContain("v1.0.0")
    expect(printed()).toContain("成功: 1 件 / 失敗: 1 件")
  })

  it("CI だけ失敗すると、その列に理由を出し、最新タグは出して終了コード 2", async () => {
    const adapter = makeAdapter({
      ci: async () => {
        throw new Error("CI が失敗")
      },
    })

    const code = await runRepoList(adapter, "github", params())

    expect(code).toBe(2)
    expect(rowOf("widgets")).toContain("v1.2.0")
    expect(rowOf("widgets")).toContain("取得失敗: CI が失敗")
  })

  it("一覧の一部の行が失敗すると終了コード 2 で、その行は追加の取得の対象にしない", async () => {
    const adapter = makeAdapter({ rejected: ["broken"] })

    const code = await runRepoList(adapter, "github", params())

    expect(code).toBe(2)
    expect(rowOf("broken")).toContain("取得失敗: 一覧の取得に失敗")
    expect(adapter.listTags).toHaveBeenCalledTimes(1)
    expect(printed()).toContain("成功: 1 件 / 失敗: 1 件")
  })

  it("--repos で絞り込み、無い名前を警告し、追加の取得も件数も絞ったあとの行で決める", async () => {
    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined)
    const adapter = makeAdapter({
      names: ["widgets", "gadgets"],
      rejected: ["broken"],
    })

    const code = await runRepoList(
      adapter,
      "github",
      params({ reposOption: "widgets,nothing" }),
    )

    expect(code).toBe(0)
    expect(printed()).toContain("acme/widgets")
    expect(printed()).not.toContain("gadgets")
    expect(printed()).not.toContain("broken")
    expect(printed()).toContain("成功: 1 件 / 失敗: 0 件")
    expect(adapter.listTags).toHaveBeenCalledTimes(1)
    expect(errorSpy).toHaveBeenCalledWith(
      "--repos に指定した次の名前は Namespace 内に見つかりません: nothing",
    )
  })

  it("--repos の結果が 0 件なら「対象リポジトリがありません。」を出し、--json は行が空", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)

    const code = await runRepoList(
      makeAdapter(),
      "github",
      params({ reposOption: "nothing" }),
    )
    expect(code).toBe(0)
    expect(printed()).toContain("対象リポジトリがありません。")

    logSpy.mockClear()
    await runRepoList(
      makeAdapter(),
      "github",
      params({ reposOption: "nothing", json: true }),
    )
    expect(lastLoggedJson()).toMatchObject({
      succeeded: 0,
      failed: 0,
      repositories: [],
    })
  })

  it("GitLab では列の見出しがプラットフォームの語になる", async () => {
    await runRepoList(makeAdapter(), "gitlab", params())

    expect(printed()).toContain("未対応のMR")
    expect(printed()).toContain("直近のパイプライン")
  })
})

describe("runRepoList の --json", () => {
  it("各行にリポジトリのリンク・最新タグ・直近の CI を、リンクつきで含める", async () => {
    const code = await runRepoList(
      makeAdapter(),
      "github",
      params({ json: true }),
    )

    expect(code).toBe(0)
    const json = lastLoggedJson()
    expect(json.succeeded).toBe(1)
    expect(json.failed).toBe(0)
    expect(json.repositories[0]).toMatchObject({
      status: "fulfilled",
      defaultBranch: "main",
      openChangeRequestCount: 2,
      webUrl: "https://git.test/acme/widgets",
      latestTag: { name: "v1.2.0", webUrl: "https://git.test/v1.2.0" },
      latestCi: { status: "succeeded", webUrl: "https://git.test/runs/1" },
    })
  })

  it("タグ無しと CI 実行なしは null、失敗は error", async () => {
    const none = makeAdapter({
      tags: async () => [],
      ci: async () => undefined,
    })
    await runRepoList(none, "github", params({ json: true }))
    expect(lastLoggedJson().repositories[0]).toMatchObject({
      latestTag: null,
      latestCi: null,
    })

    const failing = makeAdapter({
      tags: async () => {
        throw new Error("タグ一覧が失敗")
      },
      ci: async () => {
        throw new Error("CI が失敗")
      },
    })
    const code = await runRepoList(failing, "github", params({ json: true }))
    expect(code).toBe(2)
    const json = lastLoggedJson()
    expect(json.repositories[0]).toMatchObject({
      latestTag: { error: "タグ一覧が失敗" },
      latestCi: { error: "CI が失敗" },
    })
    expect(json.failed).toBe(1)
    expect(json.succeeded).toBe(0)
  })

  it("一覧の取得に失敗した行は、これまでどおり reason を持つ", async () => {
    const code = await runRepoList(
      makeAdapter({ rejected: ["broken"] }),
      "github",
      params({ json: true }),
    )

    expect(code).toBe(2)
    expect(lastLoggedJson().repositories[1]).toEqual({
      status: "rejected",
      repository: repo("broken"),
      reason: "一覧の取得に失敗",
    })
  })
})
