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
      webUrl: undefined,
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

// 対象の行(URL を返す行と返さない行、作成に失敗する行)・元ブランチが無い行・同名がある行・
// 取得に失敗する行と、一覧の取得に失敗した行(出力には現れない)を1回で出す。
function mixedAdapter(): BranchCreateAdapter {
  const branchesByRepository: Record<string, readonly string[]> = {
    widgets: ["main"],
    gadgets: ["main"],
    denied: ["main"],
    orphan: ["develop"],
    gizmos: ["main", "feature/gizmos"],
    broken: [],
  }
  const report = repositoriesReport(Object.keys(branchesByRepository))
  return {
    listNamespaces: vi.fn(async () => [namespace()]),
    listRepositories: vi.fn(async () => ({
      outcomes: [
        ...report.outcomes,
        {
          status: "rejected" as const,
          repository: repo("hidden"),
          reason: "500 Internal Server Error",
        },
      ],
      succeeded: report.succeeded,
      failed: 1,
    })),
    findBranch: vi.fn(async (repository: RepositoryRef, name: string) => {
      if (repository.name === "broken") throw new Error("403 Forbidden")
      return branchesByRepository[repository.name]?.includes(name)
        ? branch(name)
        : undefined
    }),
    createBranch: vi.fn(async (repository: RepositoryRef, name: string) => {
      if (repository.name === "denied") {
        throw new Error("ブランチを作成する権限がありません")
      }
      return {
        name,
        commitSha: "new-sha",
        webUrl:
          repository.name === "widgets"
            ? `https://example.com/acme/widgets/tree/${name}`
            : undefined,
      }
    }),
  }
}

function loggedText(): string {
  return logSpy.mock.calls.map((args: unknown[]) => args.join(" ")).join("\n")
}

describe("runBranchCreate の出力", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-07-02T03:04:05.000Z"))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("--dry-run の表は、プレビューの各行と集計を出す", async () => {
    await runBranchCreate(
      mixedAdapter(),
      baseParams({ dryRun: true, json: false }),
    )

    expect(loggedText()).toMatchInlineSnapshot(`
      "取得中...
      リポジトリ    作成されるブランチ  事前チェック                            
      acme/widgets  feature/widgets     問題なし                                
      acme/gadgets  feature/gadgets     問題なし                                
      acme/denied   feature/denied      問題なし                                
      acme/orphan   feature/orphan      元ブランチがありません: main            
      acme/gizmos   feature/gizmos      同名のブランチがあります: feature/gizmos
      acme/broken   -                   取得失敗: 403 Forbidden                 

      対象: 3 件 / 除外: 2 件 / 取得失敗: 1 件"
    `)
  })

  it("本実行の表は、プレビューに続けて結果と集計を出す", async () => {
    await runBranchCreate(
      mixedAdapter(),
      baseParams({ dryRun: false, json: false }),
    )

    expect(loggedText()).toMatchInlineSnapshot(`
      "取得中...
      リポジトリ    作成されるブランチ  事前チェック                            
      acme/widgets  feature/widgets     問題なし                                
      acme/gadgets  feature/gadgets     問題なし                                
      acme/denied   feature/denied      問題なし                                
      acme/orphan   feature/orphan      元ブランチがありません: main            
      acme/gizmos   feature/gizmos      同名のブランチがあります: feature/gizmos
      acme/broken   -                   取得失敗: 403 Forbidden                 

      対象: 3 件 / 除外: 2 件 / 取得失敗: 1 件

      リポジトリ    結果                                                                         
      acme/widgets  作成: feature/widgets (https://example.com/acme/widgets/tree/feature/widgets)
      acme/gadgets  作成: feature/gadgets                                                        
      acme/denied   失敗: ブランチを作成する権限がありません                                     

      成功: 2 件 / 失敗: 1 件"
    `)
  })

  it("--dry-run の --json は、result を null にした全文を出す", async () => {
    await runBranchCreate(mixedAdapter(), baseParams({ dryRun: true }))

    expect(loggedText()).toMatchInlineSnapshot(
      `"{"namespace":{"kind":"organization","path":"acme","label":"Acme"},"source":"main","pattern":"feature/{repo}","now":"2026-07-02T03:04:05.000Z","preview":{"succeeded":5,"failed":1,"rows":[{"status":"fulfilled","repository":{"namespace":"acme","name":"widgets"},"newBranchResolution":{"status":"resolved","value":"feature/widgets"},"precheck":{"status":"clear","description":"問題なし"},"isTarget":true},{"status":"fulfilled","repository":{"namespace":"acme","name":"gadgets"},"newBranchResolution":{"status":"resolved","value":"feature/gadgets"},"precheck":{"status":"clear","description":"問題なし"},"isTarget":true},{"status":"fulfilled","repository":{"namespace":"acme","name":"denied"},"newBranchResolution":{"status":"resolved","value":"feature/denied"},"precheck":{"status":"clear","description":"問題なし"},"isTarget":true},{"status":"fulfilled","repository":{"namespace":"acme","name":"orphan"},"newBranchResolution":{"status":"resolved","value":"feature/orphan"},"precheck":{"status":"missing-source-branch","source":"main","description":"元ブランチがありません: main"},"isTarget":false},{"status":"fulfilled","repository":{"namespace":"acme","name":"gizmos"},"newBranchResolution":{"status":"resolved","value":"feature/gizmos"},"precheck":{"status":"duplicate-branch-name","name":"feature/gizmos","description":"同名のブランチがあります: feature/gizmos"},"isTarget":false},{"status":"rejected","repository":{"namespace":"acme","name":"broken"},"reason":"403 Forbidden"}]},"result":null}"`,
    )
  })

  it("本実行の --json は、作成結果を含む全文を出す", async () => {
    await runBranchCreate(mixedAdapter(), baseParams({ dryRun: false }))

    expect(loggedText()).toMatchInlineSnapshot(
      `"{"namespace":{"kind":"organization","path":"acme","label":"Acme"},"source":"main","pattern":"feature/{repo}","now":"2026-07-02T03:04:05.000Z","preview":{"succeeded":5,"failed":1,"rows":[{"status":"fulfilled","repository":{"namespace":"acme","name":"widgets"},"newBranchResolution":{"status":"resolved","value":"feature/widgets"},"precheck":{"status":"clear","description":"問題なし"},"isTarget":true},{"status":"fulfilled","repository":{"namespace":"acme","name":"gadgets"},"newBranchResolution":{"status":"resolved","value":"feature/gadgets"},"precheck":{"status":"clear","description":"問題なし"},"isTarget":true},{"status":"fulfilled","repository":{"namespace":"acme","name":"denied"},"newBranchResolution":{"status":"resolved","value":"feature/denied"},"precheck":{"status":"clear","description":"問題なし"},"isTarget":true},{"status":"fulfilled","repository":{"namespace":"acme","name":"orphan"},"newBranchResolution":{"status":"resolved","value":"feature/orphan"},"precheck":{"status":"missing-source-branch","source":"main","description":"元ブランチがありません: main"},"isTarget":false},{"status":"fulfilled","repository":{"namespace":"acme","name":"gizmos"},"newBranchResolution":{"status":"resolved","value":"feature/gizmos"},"precheck":{"status":"duplicate-branch-name","name":"feature/gizmos","description":"同名のブランチがあります: feature/gizmos"},"isTarget":false},{"status":"rejected","repository":{"namespace":"acme","name":"broken"},"reason":"403 Forbidden"}]},"result":{"succeeded":2,"failed":1,"outcomes":[{"status":"fulfilled","repository":{"namespace":"acme","name":"widgets"},"branch":{"name":"feature/widgets","commitSha":"new-sha","webUrl":"https://example.com/acme/widgets/tree/feature/widgets"}},{"status":"fulfilled","repository":{"namespace":"acme","name":"gadgets"},"branch":{"name":"feature/gadgets","commitSha":"new-sha"}},{"status":"rejected","repository":{"namespace":"acme","name":"denied"},"reason":"ブランチを作成する権限がありません"}]}}"`,
    )
  })

  it("対象が 0 件なら、表は案内の1行、--json は空のプレビューを出す", async () => {
    const adapter = makeAdapter({})

    await runBranchCreate(adapter, baseParams({ json: false }))
    await runBranchCreate(adapter, baseParams({ json: true }))

    expect(loggedText()).toMatchInlineSnapshot(`
      "取得中...
      対象リポジトリがありません。
      {"namespace":{"kind":"organization","path":"acme","label":"Acme"},"source":"main","pattern":"feature/{repo}","now":"2026-07-02T03:04:05.000Z","preview":{"succeeded":0,"failed":0,"rows":[]},"result":null}"
    `)
  })
})
