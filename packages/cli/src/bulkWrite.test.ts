import {
  type BulkReport,
  ConnectionError,
  type Namespace,
  type RepositoryRef,
  type RepositorySummary,
  type WriteOperationKind,
} from "@git-bulk-maestro/core"
import { describe, expect, it, vi } from "vitest"
import {
  type BulkWriteDefinition,
  type BulkWriteParams,
  runBulkWrite,
} from "./bulkWrite"
import { ConnectionConfigError } from "./connection"
import { exitCodeOf } from "./exitCode"
import { captureConsole, repo } from "./testFixtures"

const NAMESPACE: Namespace = {
  kind: "organization",
  path: "acme",
  label: "Acme",
}

interface ListingOptions {
  names?: readonly string[]
  rejected?: readonly string[]
}

function listing(options: ListingOptions = {}): BulkReport<RepositorySummary> {
  const names = options.names ?? ["a", "b"]
  const rejected = options.rejected ?? []
  return {
    outcomes: [
      ...names.map((name) => ({
        status: "fulfilled" as const,
        repository: repo(name),
        value: {
          repository: repo(name),
          defaultBranch: "main",
          webUrl: undefined,
          openChangeRequestCount: 0,
        },
      })),
      ...rejected.map((name) => ({
        status: "rejected" as const,
        repository: repo(name),
        reason: "500 Internal Server Error",
      })),
    ],
    succeeded: names.length,
    failed: rejected.length,
  }
}

function adapter(options: ListingOptions = {}) {
  return {
    listNamespaces: vi.fn(async () => [NAMESPACE]),
    listRepositories: vi.fn(async () => listing(options)),
  }
}

interface FailureOptions {
  kind?: WriteOperationKind
  previewFails?: readonly string[]
  executeFails?: readonly string[]
}

// 名前で指定したリポジトリのプレビューか実行を失敗させる、最小の書き込み操作。
function definition(
  options: FailureOptions = {},
): BulkWriteDefinition<RepositoryRef, string> {
  return {
    kind: options.kind ?? "create-tag",
    previewRow: async (repository) => {
      if (options.previewFails?.includes(repository.name)) {
        throw new Error("403 Forbidden")
      }
      return repository
    },
    isTarget: () => true,
    execute: async (repository) => {
      if (options.executeFails?.includes(repository.name)) {
        throw new Error("権限がありません")
      }
      return repository.name
    },
    previewHeader: ["リポジトリ", "状態"],
    previewCells: (repository) => [repository.name, "問題なし"],
    resultCell: (name) => `作成: ${name}`,
    jsonHeader: () => ({}),
    jsonPreviewRow: () => ({}),
    jsonArtifactKey: "name",
  }
}

function params(overrides: Partial<BulkWriteParams> = {}): BulkWriteParams {
  return {
    namespacePath: "acme",
    reposOption: undefined,
    dryRun: false,
    yes: false,
    concurrency: 8,
    json: false,
    ...overrides,
  }
}

const out = captureConsole()

function errorLines(): string[] {
  return out.error.mock.calls.map((args: unknown[]) => args.join(" "))
}

describe("runBulkWrite", () => {
  it("本実行で全件が成功したら終了コード 0", async () => {
    const code = await exitCodeOf(() =>
      runBulkWrite(adapter(), params(), definition()),
    )

    expect(code).toBe(0)
  })

  it("--dry-run で取得の失敗が無ければ終了コード 0", async () => {
    const code = await exitCodeOf(() =>
      runBulkWrite(adapter(), params({ dryRun: true }), definition()),
    )

    expect(code).toBe(0)
  })

  it("対象が 0 件でも終了コード 0", async () => {
    const code = await exitCodeOf(() =>
      runBulkWrite(adapter({ names: [] }), params(), definition()),
    )

    expect(code).toBe(0)
  })

  it("本実行で実行の対象が 0 件なら、空の結果の表と件数の代わりに「実行の対象がありません。」を出す", async () => {
    const code = await exitCodeOf(() =>
      runBulkWrite(adapter(), params(), {
        ...definition(),
        isTarget: () => false,
      }),
    )

    const output = out.log.mock.calls.map((args) => String(args[0]))
    expect(code).toBe(0)
    expect(output).toContain("実行の対象がありません。")
    expect(output.some((line) => line.startsWith("成功:"))).toBe(false)
    expect(output.some((line) => line.includes("結果"))).toBe(false)
  })

  it("--dry-run は --yes の有無によらず execute を一切呼ばない", async () => {
    const execute = vi.fn(async (repository: RepositoryRef) => repository.name)

    for (const yes of [false, true]) {
      const code = await exitCodeOf(() =>
        runBulkWrite(adapter(), params({ dryRun: true, yes }), {
          ...definition({ kind: "change-default-branch" }),
          execute,
        }),
      )
      expect(code).toBe(0)
    }

    expect(execute).not.toHaveBeenCalled()
  })

  it("--dry-run の --json は、result を null にして出す", async () => {
    await runBulkWrite(
      adapter(),
      params({ dryRun: true, json: true }),
      definition(),
    )

    expect(JSON.parse(String(out.log.mock.calls.at(-1)?.[0]))).toMatchObject({
      preview: { succeeded: 2, failed: 0 },
      result: null,
    })
  })

  it("--repos で指定した名前だけを実行する", async () => {
    const execute = vi.fn(async (repository: RepositoryRef) => repository.name)

    await runBulkWrite(adapter(), params({ reposOption: "a" }), {
      ...definition(),
      execute,
    })

    expect(execute).toHaveBeenCalledTimes(1)
    expect(execute).toHaveBeenCalledWith(repo("a"))
  })

  it("実行の失敗はリポジトリごとの理由として残し、他を止めない", async () => {
    await runBulkWrite(
      adapter(),
      params({ json: true }),
      definition({ executeFails: ["a"] }),
    )

    expect(JSON.parse(String(out.log.mock.calls.at(-1)?.[0]))).toMatchObject({
      result: {
        succeeded: 1,
        failed: 1,
        outcomes: [
          {
            status: "rejected",
            repository: repo("a"),
            reason: "権限がありません",
          },
          { status: "fulfilled", repository: repo("b"), name: "b" },
        ],
      },
    })
  })

  it("対象リポジトリが無ければ、表は案内の1行、--json は空のプレビューを出す", async () => {
    const empty = adapter({ names: [] })

    await runBulkWrite(empty, params(), definition())
    await runBulkWrite(empty, params({ json: true }), definition())

    expect(out.log.mock.calls.map((args) => String(args[0]))).toEqual([
      "取得中...",
      "対象リポジトリがありません。",
      expect.stringContaining('"preview":{"succeeded":0,"failed":0,"rows":[]}'),
    ])
  })

  it("--repos の未知の名前は警告して続行し、終了コードは他の行の結果に従う", async () => {
    const code = await exitCodeOf(() =>
      runBulkWrite(adapter(), params({ reposOption: "a,ghost" }), definition()),
    )

    expect(code).toBe(0)
    expect(errorLines()).toEqual([
      "--repos に指定した次の名前は Namespace 内に見つかりません: ghost",
    ])
  })

  it("--namespace が無ければ候補を出して終了コード 1", async () => {
    const code = await exitCodeOf(() =>
      runBulkWrite(
        adapter(),
        params({ namespacePath: undefined }),
        definition(),
      ),
    )

    expect(code).toBe(1)
    expect(errorLines()).toEqual([
      "--namespace を指定してください。指定できる Namespace:\n  - acme(Acme)",
    ])
  })

  it("該当しない --namespace は終了コード 1", async () => {
    const code = await exitCodeOf(() =>
      runBulkWrite(
        adapter(),
        params({ namespacePath: "nowhere" }),
        definition(),
      ),
    )

    expect(code).toBe(1)
  })

  it("接続に失敗したら理由の次の行に案内を出して終了コード 1", async () => {
    const failing = adapter()
    failing.listNamespaces.mockRejectedValue(
      new ConnectionError("認証に失敗しました", "unauthorized"),
    )

    const code = await exitCodeOf(() =>
      runBulkWrite(failing, params(), definition()),
    )

    expect(code).toBe(1)
    expect(errorLines()).toEqual([
      "認証に失敗しました",
      "アクセストークンが正しいか、有効期限が切れていないかを確認してください。",
    ])
  })

  it("案内の無い種類の接続の失敗は、理由の1行だけを出して終了コード 1", async () => {
    const failing = adapter()
    failing.listNamespaces.mockRejectedValue(
      new ConnectionError("想定外の応答です", "unknown"),
    )

    const code = await exitCodeOf(() =>
      runBulkWrite(failing, params(), definition()),
    )

    expect(code).toBe(1)
    expect(errorLines()).toEqual(["想定外の応答です"])
  })

  it("接続設定が足りなければ終了コード 1", async () => {
    const code = await exitCodeOf(async () => {
      throw new ConnectionConfigError("接続情報を解決できません")
    })

    expect(code).toBe(1)
  })

  it("本実行で1件でも失敗したら終了コード 2", async () => {
    const code = await exitCodeOf(() =>
      runBulkWrite(adapter(), params(), definition({ executeFails: ["b"] })),
    )

    expect(code).toBe(2)
  })

  it("--dry-run でもプレビューの取得に失敗した行があれば終了コード 2", async () => {
    const code = await exitCodeOf(() =>
      runBulkWrite(
        adapter(),
        params({ dryRun: true }),
        definition({ previewFails: ["b"] }),
      ),
    )

    expect(code).toBe(2)
  })

  it("一覧の取得に失敗して外した行があれば、標準エラーに理由を出して終了コード 2", async () => {
    const code = await exitCodeOf(() =>
      runBulkWrite(adapter({ rejected: ["hidden"] }), params(), definition()),
    )

    expect(code).toBe(2)
    expect(errorLines()).toEqual([
      "一覧の取得に失敗したため対象から外しました: acme/hidden: 500 Internal Server Error",
    ])
  })
})
