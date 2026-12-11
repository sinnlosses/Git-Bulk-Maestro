import type {
  BulkReport,
  Namespace,
  RepositoryRef,
  RepositorySummary,
  Tag,
} from "@git-bulk-maestro/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  runTagCreate,
  type TagCreateAdapter,
  type TagCreateParams,
} from "./tag"

function namespace(): Namespace {
  return { kind: "organization", path: "acme", label: "Acme" }
}

function repo(name: string): RepositoryRef {
  return { namespace: "acme", name }
}

function tag(name: string): Tag {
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

interface AdapterOptions {
  repositoryNames?: readonly string[]
  tagsByRepository?: Record<string, Tag[]>
  hasCommitsSince?: (repository: RepositoryRef) => boolean | Promise<boolean>
}

function makeAdapter(options: AdapterOptions = {}): TagCreateAdapter {
  const repositoryNames = options.repositoryNames ?? ["widgets"]
  const tagsByRepository = options.tagsByRepository ?? {
    widgets: [tag("v1.0.0")],
  }
  const hasCommitsSince = options.hasCommitsSince ?? (() => true)

  return {
    listNamespaces: vi.fn(async () => [namespace()]),
    listRepositories: vi.fn(async () => repositoriesReport(repositoryNames)),
    listTags: vi.fn(async (repository: RepositoryRef) =>
      tagsByRepository[repository.name] === undefined
        ? []
        : [...(tagsByRepository[repository.name] ?? [])],
    ),
    hasCommitsSince: vi.fn(async (repository: RepositoryRef) =>
      hasCommitsSince(repository),
    ),
    createTag: vi.fn(async (_repository: RepositoryRef, name: string) => ({
      name,
      commitSha: "new-sha",
      webUrl: undefined,
    })),
  }
}

function baseParams(overrides: Partial<TagCreateParams> = {}): TagCreateParams {
  return {
    namespacePath: "acme",
    reposOption: undefined,
    ref: "release/2026-07-02",
    pattern: "v{next-patch}",
    json: true,
    includeUnchanged: false,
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
  const lastCall = logSpy.mock.calls.at(-1)
  const output = lastCall?.[0]
  if (typeof output !== "string") {
    throw new Error("console.log に文字列以外が渡されました")
  }
  return JSON.parse(output)
}

describe("runTagCreate", () => {
  it("--dry-run では createTag を一切呼ばない", async () => {
    const adapter = makeAdapter()

    await runTagCreate(adapter, baseParams({ dryRun: true }))

    expect(adapter.createTag).not.toHaveBeenCalled()
  })

  it("--dry-run の --json 出力は JSON.parse できる", async () => {
    const adapter = makeAdapter()

    await runTagCreate(adapter, baseParams({ dryRun: true, json: true }))

    const parsed = lastLoggedJson()
    expect(parsed).toMatchObject({
      ref: "release/2026-07-02",
      pattern: "v{next-patch}",
      result: null,
    })
  })

  it("--dry-run でなければ対象リポジトリに解決済みの名前で createTag を呼ぶ", async () => {
    const adapter = makeAdapter()

    await runTagCreate(adapter, baseParams({ dryRun: false }))

    expect(adapter.createTag).toHaveBeenCalledWith(
      repo("widgets"),
      "v1.0.1",
      "release/2026-07-02",
    )
  })

  it("本実行の --json 出力も JSON.parse でき、作成結果を含む", async () => {
    const adapter = makeAdapter()

    await runTagCreate(adapter, baseParams({ dryRun: false, json: true }))

    const parsed = lastLoggedJson()
    expect(parsed).toMatchObject({
      result: { succeeded: 1, failed: 0 },
    })
  })

  it("同名のタグが既にあるリポジトリは作成の対象から外す", async () => {
    // next-* はその時点の最大バージョンから+1するため、パターンモードでは同名衝突を
    // 再現できない(常に未使用の名前になる)。ここでは固定名のパターンで衝突させる。
    const adapter = makeAdapter({
      repositoryNames: ["dup", "ok"],
      tagsByRepository: {
        dup: [tag("release-fixed")],
        ok: [tag("v1.0.0")],
      },
    })

    await runTagCreate(
      adapter,
      baseParams({ dryRun: false, pattern: "release-fixed" }),
    )

    expect(adapter.createTag).not.toHaveBeenCalledWith(
      repo("dup"),
      expect.anything(),
      expect.anything(),
    )
    expect(adapter.createTag).toHaveBeenCalledWith(
      repo("ok"),
      "release-fixed",
      "release/2026-07-02",
    )
  })

  it("自動採番できないリポジトリは作成の対象から外す", async () => {
    const adapter = makeAdapter({
      repositoryNames: ["no-semver"],
      tagsByRepository: { "no-semver": [tag("release-2026")] },
    })

    await runTagCreate(adapter, baseParams({ dryRun: false }))

    expect(adapter.createTag).not.toHaveBeenCalled()
  })

  it("差分が無いリポジトリは既定では対象から外す", async () => {
    const adapter = makeAdapter({ hasCommitsSince: () => false })

    await runTagCreate(adapter, baseParams({ dryRun: false }))

    expect(adapter.createTag).not.toHaveBeenCalled()
  })

  it("--include-unchanged を付けると差分が無いリポジトリも対象に含める", async () => {
    const adapter = makeAdapter({ hasCommitsSince: () => false })

    await runTagCreate(
      adapter,
      baseParams({ dryRun: false, includeUnchanged: true }),
    )

    expect(adapter.createTag).toHaveBeenCalledWith(
      repo("widgets"),
      "v1.0.1",
      "release/2026-07-02",
    )
  })

  it("対象ブランチが無いリポジトリは状態を clear のまま作成を試みる", async () => {
    const adapter = makeAdapter({
      hasCommitsSince: () => {
        throw new Error("404 Not Found")
      },
    })

    await runTagCreate(adapter, baseParams({ dryRun: true, json: true }))

    const parsed = lastLoggedJson()
    expect(parsed).toMatchObject({
      preview: {
        rows: [
          {
            hasTargetBranch: false,
            isTarget: true,
            precheck: { status: "clear" },
          },
        ],
      },
    })
  })

  it("--repos で指定した名前だけを対象にする", async () => {
    const adapter = makeAdapter({
      repositoryNames: ["a", "b"],
      tagsByRepository: { a: [tag("v1.0.0")], b: [tag("v1.0.0")] },
    })

    await runTagCreate(adapter, baseParams({ dryRun: false, reposOption: "a" }))

    expect(adapter.createTag).toHaveBeenCalledTimes(1)
    expect(adapter.createTag).toHaveBeenCalledWith(
      repo("a"),
      "v1.0.1",
      "release/2026-07-02",
    )
  })
})

// 対象の行・差分なしで対象外の行・対象ブランチが無い行・タグの取得に失敗する行と、
// 一覧の取得に失敗した行(出力には現れない)を1回で出す。
function mixedAdapter(): TagCreateAdapter {
  const report = repositoriesReport(["widgets", "stale", "nobranch", "broken"])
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
    listTags: vi.fn(async (repository: RepositoryRef) => {
      if (repository.name === "broken") throw new Error("403 Forbidden")
      return [tag("v1.0.0")]
    }),
    hasCommitsSince: vi.fn(async (repository: RepositoryRef) => {
      if (repository.name === "nobranch") throw new Error("404 Not Found")
      return repository.name !== "stale"
    }),
    createTag: vi.fn(async (repository: RepositoryRef, name: string) => {
      if (repository.name === "nobranch") {
        throw new Error("対象ブランチがありません")
      }
      return { name, commitSha: "new-sha", webUrl: undefined }
    }),
  }
}

function loggedText(): string {
  return logSpy.mock.calls.map((args: unknown[]) => args.join(" ")).join("\n")
}

describe("runTagCreate の出力", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-07-02T03:04:05.000Z"))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("--dry-run の表は、プレビューの各行と集計を出す", async () => {
    await runTagCreate(
      mixedAdapter(),
      baseParams({ dryRun: true, json: false }),
    )

    expect(loggedText()).toMatchInlineSnapshot(`
      "取得中...
      リポジトリ                              最新タグ  新しいタグ  状態                   
      acme/widgets                            v1.0.0    v1.0.1      問題なし               
      acme/stale                              v1.0.0    v1.0.1      差分がありません       
      acme/nobranch [警告: 対象ブランチなし]  v1.0.0    v1.0.1      問題なし               
      acme/broken                             -         -           取得失敗: 403 Forbidden

      対象: 2 件 / 除外: 1 件 / 取得失敗: 1 件"
    `)
  })

  it("本実行の表は、プレビューに続けて結果と集計を出す", async () => {
    await runTagCreate(
      mixedAdapter(),
      baseParams({ dryRun: false, json: false }),
    )

    expect(loggedText()).toMatchInlineSnapshot(`
      "取得中...
      リポジトリ                              最新タグ  新しいタグ  状態                   
      acme/widgets                            v1.0.0    v1.0.1      問題なし               
      acme/stale                              v1.0.0    v1.0.1      差分がありません       
      acme/nobranch [警告: 対象ブランチなし]  v1.0.0    v1.0.1      問題なし               
      acme/broken                             -         -           取得失敗: 403 Forbidden

      対象: 2 件 / 除外: 1 件 / 取得失敗: 1 件

      リポジトリ     結果                          
      acme/widgets   作成: v1.0.1                  
      acme/nobranch  失敗: 対象ブランチがありません

      成功: 1 件 / 失敗: 1 件"
    `)
  })

  it("--dry-run の --json は、result を null にした全文を出す", async () => {
    await runTagCreate(mixedAdapter(), baseParams({ dryRun: true }))

    expect(loggedText()).toMatchInlineSnapshot(
      `"{"namespace":{"kind":"organization","path":"acme","label":"Acme"},"ref":"release/2026-07-02","pattern":"v{next-patch}","now":"2026-07-02T03:04:05.000Z","includeUnchanged":false,"preview":{"succeeded":3,"failed":1,"rows":[{"status":"fulfilled","repository":{"namespace":"acme","name":"widgets"},"latestTag":{"name":"v1.0.0","commitSha":"sha-v1.0.0"},"newTagResolution":{"status":"resolved","value":"v1.0.1"},"hasTargetBranch":true,"precheck":{"status":"clear","description":"問題なし"},"isTarget":true,"isTargetIncludingUnchanged":true},{"status":"fulfilled","repository":{"namespace":"acme","name":"stale"},"latestTag":{"name":"v1.0.0","commitSha":"sha-v1.0.0"},"newTagResolution":{"status":"resolved","value":"v1.0.1"},"hasTargetBranch":true,"precheck":{"status":"no-commits-since-latest-tag","description":"差分がありません"},"isTarget":false,"isTargetIncludingUnchanged":true},{"status":"fulfilled","repository":{"namespace":"acme","name":"nobranch"},"latestTag":{"name":"v1.0.0","commitSha":"sha-v1.0.0"},"newTagResolution":{"status":"resolved","value":"v1.0.1"},"hasTargetBranch":false,"precheck":{"status":"clear","description":"問題なし"},"isTarget":true,"isTargetIncludingUnchanged":true},{"status":"rejected","repository":{"namespace":"acme","name":"broken"},"reason":"403 Forbidden"}]},"result":null}"`,
    )
  })

  it("本実行の --json は、作成結果を含む全文を出す", async () => {
    await runTagCreate(mixedAdapter(), baseParams({ dryRun: false }))

    expect(loggedText()).toMatchInlineSnapshot(
      `"{"namespace":{"kind":"organization","path":"acme","label":"Acme"},"ref":"release/2026-07-02","pattern":"v{next-patch}","now":"2026-07-02T03:04:05.000Z","includeUnchanged":false,"preview":{"succeeded":3,"failed":1,"rows":[{"status":"fulfilled","repository":{"namespace":"acme","name":"widgets"},"latestTag":{"name":"v1.0.0","commitSha":"sha-v1.0.0"},"newTagResolution":{"status":"resolved","value":"v1.0.1"},"hasTargetBranch":true,"precheck":{"status":"clear","description":"問題なし"},"isTarget":true,"isTargetIncludingUnchanged":true},{"status":"fulfilled","repository":{"namespace":"acme","name":"stale"},"latestTag":{"name":"v1.0.0","commitSha":"sha-v1.0.0"},"newTagResolution":{"status":"resolved","value":"v1.0.1"},"hasTargetBranch":true,"precheck":{"status":"no-commits-since-latest-tag","description":"差分がありません"},"isTarget":false,"isTargetIncludingUnchanged":true},{"status":"fulfilled","repository":{"namespace":"acme","name":"nobranch"},"latestTag":{"name":"v1.0.0","commitSha":"sha-v1.0.0"},"newTagResolution":{"status":"resolved","value":"v1.0.1"},"hasTargetBranch":false,"precheck":{"status":"clear","description":"問題なし"},"isTarget":true,"isTargetIncludingUnchanged":true},{"status":"rejected","repository":{"namespace":"acme","name":"broken"},"reason":"403 Forbidden"}]},"result":{"succeeded":1,"failed":1,"outcomes":[{"status":"fulfilled","repository":{"namespace":"acme","name":"widgets"},"tag":{"name":"v1.0.1","commitSha":"new-sha"}},{"status":"rejected","repository":{"namespace":"acme","name":"nobranch"},"reason":"対象ブランチがありません"}]}}"`,
    )
  })

  it("対象が 0 件なら、表は案内の1行、--json は空のプレビューを出す", async () => {
    const adapter = makeAdapter({ repositoryNames: [] })

    await runTagCreate(adapter, baseParams({ json: false }))
    await runTagCreate(adapter, baseParams({ json: true }))

    expect(loggedText()).toMatchInlineSnapshot(`
      "取得中...
      対象リポジトリがありません。
      {"namespace":{"kind":"organization","path":"acme","label":"Acme"},"ref":"release/2026-07-02","pattern":"v{next-patch}","now":"2026-07-02T03:04:05.000Z","includeUnchanged":false,"preview":{"succeeded":0,"failed":0,"rows":[]},"result":null}"
    `)
  })
})
