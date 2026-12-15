import {
  type Branch,
  type Comparison,
  ConnectionError,
  createPlatformAdapter,
  latestReleaseTag,
  type Namespace,
  type PlatformAdapter,
  type PlatformKind,
  type RepositoryRef,
  type Tag,
} from "@git-conductor/core"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { type ControlClient, controlClient } from "./controlClient"
import { type FakePlatform, startFakePlatform } from "./server"

// SDK(Octokit)は console.error / console.warn を読み込み時に束ねる。出力を数えるため、
// import の前(巻き上げ)に spy を張る。
const consoleSpies = vi.hoisted(() => ({
  error: vi.spyOn(console, "error").mockImplementation(() => {}),
  warn: vi.spyOn(console, "warn").mockImplementation(() => {}),
}))

// 実際のアダプタを偽プラットフォームに HTTP で接続し、同じシナリオを各プラットフォームで走らせて、
// 中立の型の結果が一致することを確かめる。

type Adapter = PlatformAdapter

const PLATFORMS: readonly PlatformKind[] = ["github", "gitlab"]

let platform: FakePlatform
let control: ControlClient

beforeAll(async () => {
  platform = await startFakePlatform()
  control = controlClient(platform.url)
})

afterAll(async () => {
  await platform.close()
})

const calledMethods = new Map<PlatformKind, Set<string>>(
  PLATFORMS.map((kind) => [kind, new Set<string>()]),
)

function methodNamesOf(adapter: Adapter): string[] {
  return Object.entries(adapter)
    .filter(([, value]) => typeof value === "function")
    .map(([name]) => name)
}

/** 呼ばれたメソッドの名前をプラットフォームごとに記録するアダプタを返す。 */
function adapterFor(kind: PlatformKind, token = platform.token): Adapter {
  const adapter = createPlatformAdapter({
    endpoint: { kind, baseUrl: platform.baseUrlOf(kind) },
    token,
  })
  const recorded: Record<string, unknown> = { ...adapter }
  for (const name of methodNamesOf(adapter)) {
    const method = (adapter as unknown as Record<string, unknown>)[name] as (
      ...args: unknown[]
    ) => unknown
    recorded[name] = (...args: unknown[]) => {
      calledMethods.get(kind)?.add(name)
      return method(...args)
    }
  }
  return recorded as unknown as Adapter
}

interface PlatformResult<T> {
  kind: PlatformKind
  value: T
}

/** シナリオを、プラットフォームごとに初期状態から1回ずつ走らせる。 */
async function runOnEach<T>(
  scenario: (adapter: Adapter) => Promise<T>,
  token?: string,
): Promise<PlatformResult<T>[]> {
  const results: PlatformResult<T>[] = []
  for (const kind of PLATFORMS) {
    await control.reset()
    results.push({ kind, value: await scenario(adapterFor(kind, token)) })
  }
  return results
}

/** 全プラットフォームの結果が互いに一致することを確かめ、その値を返す。 */
function sameOnAll<T>(results: readonly PlatformResult<T>[]): T {
  const [first, ...others] = results
  if (first === undefined) throw new Error("プラットフォームが1つも無い")
  for (const other of others) {
    expect(other.value, `${other.kind} と ${first.kind} の結果`).toEqual(
      first.value,
    )
  }
  return first.value
}

/**
 * 失敗の分類。`ConnectionError` はその種別、それ以外は理由の全文。
 */
function classify(error: unknown): string {
  if (error instanceof ConnectionError) return `ConnectionError:${error.kind}`
  return error instanceof Error ? error.message : String(error)
}

async function failureOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run()
  } catch (error) {
    return classify(error)
  }
  return "成功した"
}

/** 失敗の理由の全文(`classify` を通さない)。 */
async function messageOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run()
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
  return "成功した"
}

// 拒否の理由の括弧の中はプラットフォームの応答の原文なので、比べない。
function withoutDetail(failure: string): string {
  return failure.replace(/\(.+\)$/, "(原文)")
}

// webUrl はプラットフォームごとに形が違うので、取れたかどうかだけを比べる。
function neutralBranch(branch: Branch | undefined) {
  if (branch === undefined) return undefined
  return {
    name: branch.name,
    commitSha: branch.commitSha,
    hasWebUrl: branch.webUrl !== undefined,
  }
}

function neutralTags(tags: readonly Tag[]) {
  return [...tags]
    .map((tag) => ({ name: tag.name, commitSha: tag.commitSha }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

function ref(name: string): RepositoryRef {
  return { namespace: "acme-platform", name }
}

const ACME_PLATFORM: Namespace = {
  kind: "organization",
  path: "acme-platform",
  label: "acme-platform",
}

async function repositoryRows(adapter: Adapter, namespace: Namespace) {
  const report = await adapter.listRepositories(namespace)
  return report.outcomes
    .map((outcome) =>
      outcome.status === "fulfilled"
        ? {
            name: outcome.repository.name,
            defaultBranch: outcome.value.defaultBranch,
            openChangeRequestCount: outcome.value.openChangeRequestCount,
          }
        : { name: outcome.repository.name, reason: outcome.reason },
    )
    .sort((a, b) => a.name.localeCompare(b.name))
}

describe("契約: 読み取り", () => {
  // スコープの名前はプラットフォームごとに違う(repo と api)ので、取れたかどうかだけを比べる。
  it("verifyConnection が接続したユーザーとトークンの有効期限を返す", async () => {
    const identity = sameOnAll(
      await runOnEach(async (adapter) => {
        const { username, scopes, expiresAt } = await adapter.verifyConnection()
        return { username, hasScopes: scopes !== undefined, expiresAt }
      }),
    )

    expect(identity).toEqual({
      username: "demo-user",
      hasScopes: true,
      expiresAt: "2027-12-31T00:00:00.000Z",
    })
  })

  it("listNamespaces が自分の Namespace と所属 Organization を返す", async () => {
    const namespaces = sameOnAll(
      await runOnEach((adapter) => adapter.listNamespaces()),
    )

    expect(namespaces).toEqual([
      { kind: "user", path: "demo-user", label: "Demo User" },
      ACME_PLATFORM,
      { kind: "organization", path: "acme-labs", label: "acme-labs" },
    ])
  })

  it("listRepositories が既定ブランチと、下書きを除いたオープンな変更リクエストの件数を返す", async () => {
    const rows = sameOnAll(
      await runOnEach(async (adapter) => {
        const namespaces = await adapter.listNamespaces()
        return Promise.all(
          namespaces.map(async (namespace) => ({
            namespace: namespace.path,
            rows: await repositoryRows(adapter, namespace),
          })),
        )
      }),
    )

    const acme = rows.find((row) => row.namespace === "acme-platform")
    expect(acme?.rows).toEqual([
      {
        name: "admin-portal",
        defaultBranch: "main",
        openChangeRequestCount: 0,
      },
      {
        name: "auth-service",
        defaultBranch: "main",
        openChangeRequestCount: 1,
      },
      { name: "billing-api", defaultBranch: "main", openChangeRequestCount: 3 },
      {
        name: "feature-flags",
        defaultBranch: "main",
        openChangeRequestCount: 2,
      },
      {
        name: "inventory-api",
        defaultBranch: "main",
        openChangeRequestCount: 0,
      },
      {
        name: "legacy-importer",
        defaultBranch: "master",
        openChangeRequestCount: 0,
      },
      {
        name: "mobile-bff",
        defaultBranch: "develop",
        openChangeRequestCount: 4,
      },
      {
        name: "notification-worker",
        defaultBranch: "main",
        openChangeRequestCount: 2,
      },
      {
        name: "payment-gateway",
        defaultBranch: "main",
        openChangeRequestCount: 5,
      },
      {
        name: "report-batch",
        defaultBranch: "main",
        openChangeRequestCount: 1,
      },
      {
        name: "search-indexer",
        defaultBranch: "main",
        openChangeRequestCount: 0,
      },
      { name: "web-console", defaultBranch: "main", openChangeRequestCount: 0 },
    ])
    expect(
      rows.find((row) => row.namespace === "acme-labs")?.rows,
    ).toHaveLength(3)
    expect(rows.find((row) => row.namespace === "demo-user")?.rows).toEqual([
      { name: "dotfiles", defaultBranch: "main", openChangeRequestCount: 0 },
      { name: "playground", defaultBranch: "main", openChangeRequestCount: 0 },
    ])
  })

  it("listRepositories が各リポジトリのページの URL を返す", async () => {
    // webUrl はプラットフォームごとに形が違うので、取れたかどうかだけを比べる。
    const linked = sameOnAll(
      await runOnEach(async (adapter) => {
        const report = await adapter.listRepositories(ACME_PLATFORM)
        return report.outcomes.map((outcome) =>
          outcome.status === "fulfilled"
            ? outcome.value.webUrl !== undefined
            : "rejected",
        )
      }),
    )
    expect(linked.length).toBeGreaterThan(0)
    expect(linked.every((value) => value === true)).toBe(true)
  })

  it("listTags がタグの名前とコミットを返し、タグのページへのリンクを持つ", async () => {
    const linked = sameOnAll(
      await runOnEach(async (adapter) => {
        const tags = await adapter.listTags(ref("billing-api"))
        return tags.map((tag) => tag.webUrl?.includes("/tree/") === true)
      }),
    )
    expect(linked).toEqual([true, true])

    const tags = sameOnAll(
      await runOnEach(async (adapter) => {
        const rows = await repositoryRows(adapter, ACME_PLATFORM)
        return Promise.all(
          rows.map(async (row) => ({
            name: row.name,
            tags: neutralTags(await adapter.listTags(ref(row.name))),
          })),
        )
      }),
    )

    const names = (repository: string) =>
      tags.find((row) => row.name === repository)?.tags.map((tag) => tag.name)
    expect(names("billing-api")).toEqual(["v1.0.0", "v1.1.0"])
    expect(names("inventory-api")).toEqual([])
    expect(names("report-batch")).toEqual(["nightly-20260601", "stable"])
  })

  it("listTagsContaining が名前に文字列を含むタグだけを、指すコミットの日時つきで返す", async () => {
    const matched = sameOnAll(
      await runOnEach(async (adapter) => {
        const dated = async (repository: string, text: string) =>
          (await adapter.listTagsContaining(ref(repository), text))
            .map((tag) => ({ name: tag.name, committedAt: tag.committedAt }))
            .sort((a, b) => a.name.localeCompare(b.name))
        return {
          nightly: await dated("report-batch", "nightly"),
          v1: await dated("billing-api", "v1"),
        }
      }),
    )

    expect(matched.nightly.map((tag) => tag.name)).toEqual(["nightly-20260601"])
    expect(matched.v1.map((tag) => tag.name)).toEqual(["v1.0.0", "v1.1.0"])
    for (const tag of [...matched.nightly, ...matched.v1]) {
      expect(Number.isNaN(Date.parse(tag.committedAt))).toBe(false)
    }
  })

  it("hasCommitsSince が、最新のリリースのタグ以降に対象ブランチへコミットがあるかを返す", async () => {
    const commitsSince = sameOnAll(
      await runOnEach(async (adapter) => {
        const rows = await repositoryRows(adapter, ACME_PLATFORM)
        const entries = await Promise.all(
          rows.map(async (row) => {
            if (row.defaultBranch === undefined) {
              throw new Error(`${row.name} の一覧の取得に失敗した`)
            }
            const latest = latestReleaseTag(
              await adapter.listTags(ref(row.name)),
            )
            if (latest === undefined) {
              return [row.name, "タグなし"] as const
            }
            return [
              row.name,
              await adapter.hasCommitsSince(
                ref(row.name),
                latest,
                row.defaultBranch,
              ),
            ] as const
          }),
        )
        const mobileTags = await adapter.listTags(ref("mobile-bff"))
        const mobileLatest = latestReleaseTag(mobileTags)
        if (mobileLatest === undefined)
          throw new Error("mobile-bff にタグが無い")
        return {
          byRepository: Object.fromEntries(entries),
          mobileBffMain: await adapter.hasCommitsSince(
            ref("mobile-bff"),
            mobileLatest,
            "main",
          ),
        }
      }),
    )

    expect(commitsSince).toEqual({
      byRepository: {
        "admin-portal": true,
        "auth-service": false,
        "billing-api": true,
        "feature-flags": true,
        "inventory-api": "タグなし",
        "legacy-importer": true,
        "mobile-bff": true,
        "notification-worker": true,
        "payment-gateway": true,
        "report-batch": "タグなし",
        "search-indexer": true,
        "web-console": true,
      },
      mobileBffMain: false,
    })
  })

  it("findBranch が、あるブランチを返し、無いブランチに undefined を返す", async () => {
    const branches = sameOnAll(
      await runOnEach(async (adapter) => ({
        release: neutralBranch(
          await adapter.findBranch(ref("admin-portal"), "release/2026-07"),
        ),
        mobileMain: neutralBranch(
          await adapter.findBranch(ref("mobile-bff"), "main"),
        ),
        legacyMaster: neutralBranch(
          await adapter.findBranch(ref("legacy-importer"), "master"),
        ),
        legacyMain: neutralBranch(
          await adapter.findBranch(ref("legacy-importer"), "main"),
        ),
      })),
    )

    expect(branches.release).toMatchObject({
      name: "release/2026-07",
      hasWebUrl: true,
    })
    expect(branches.mobileMain?.name).toBe("main")
    expect(branches.legacyMaster?.name).toBe("master")
    expect(branches.legacyMain).toBeUndefined()
  })
})

// ref のリンクはプラットフォームごとに形が違うので、ref のページを指す(`/tree/` を含む)かだけを比べる。
function neutralRefs(refs: readonly (Branch | Tag)[]) {
  return refs.map((item) => ({
    name: item.name,
    commitSha: item.commitSha,
    linksToRef: item.webUrl?.includes("/tree/") === true,
  }))
}

/** 既定ブランチ `main` のほかに、ブランチ `extraBranches` 件とタグ `tags` 件を持つリポジトリを足す。 */
async function addRefRepository(
  name: string,
  extraBranches: number,
  tags: number,
): Promise<void> {
  const numbered = (count: number, prefix: string) =>
    Object.fromEntries(
      Array.from({ length: count }, (_, index) => [`${prefix}${index}`, 1]),
    )
  const response = await control.addRepository("acme-platform", {
    name,
    defaultBranch: "main",
    history: ["Initial commit"],
    branches: numbered(extraBranches, "b/"),
    tags: numbered(tags, "t"),
  })
  expect(response.status).toBe(201)
}

describe("契約: ブランチとタグの一覧", () => {
  it("ページをまたいで全件を重複なく取得し、ref のリンクを導出する", async () => {
    const result = sameOnAll(
      await runOnEach(async (adapter) => {
        const branches = await adapter.listBranches(ref("admin-portal"))
        const tags = await adapter.listAllTags(ref("admin-portal"))
        return {
          branches: {
            ...branches,
            refs: neutralRefs(branches.refs).sort((a, b) =>
              a.name.localeCompare(b.name),
            ),
          },
          tags: { ...tags, refs: neutralRefs(tags.refs) },
        }
      }),
    )

    const names = result.branches.refs.map((item) => item.name)
    expect(new Set(names).size).toBe(names.length)
    expect(names.length).toBeGreaterThan(100)
    expect(names).toEqual(
      expect.arrayContaining(["main", "release/2026-07", "bulk/001"]),
    )
    expect(result.branches.truncated).toBe(false)
    expect(result.tags.refs.map((item) => item.name)).toEqual(["v1.4.0"])
    expect(result.branches.refs.every((item) => item.linksToRef)).toBe(true)
    expect(result.tags.refs.every((item) => item.linksToRef)).toBe(true)
  })

  it("上限(1,000件)ちょうどは truncated が偽、1件超えると真で1,000件に切る", async () => {
    const limits = sameOnAll(
      await runOnEach(async (adapter) => {
        // 既定ブランチ `main` の分があるので、追加のブランチは上限より1件少なく数える。
        await addRefRepository("limit-exact", 999, 1000)
        await addRefRepository("limit-over", 1000, 1001)
        const summarize = (list: { refs: unknown[]; truncated: boolean }) => ({
          count: list.refs.length,
          truncated: list.truncated,
        })
        return {
          exactBranches: summarize(
            await adapter.listBranches(ref("limit-exact")),
          ),
          exactTags: summarize(await adapter.listAllTags(ref("limit-exact"))),
          overBranches: summarize(
            await adapter.listBranches(ref("limit-over")),
          ),
          overTags: summarize(await adapter.listAllTags(ref("limit-over"))),
        }
      }),
    )

    expect(limits).toEqual({
      exactBranches: { count: 1000, truncated: false },
      exactTags: { count: 1000, truncated: false },
      overBranches: { count: 1000, truncated: true },
      overTags: { count: 1000, truncated: true },
    })
  })

  // 既存の挙動の固定。GitHub は先頭の1ページ(100件)だけを取る。GitLab は Gitbeaker が既定で
  // 全ページを辿るので150件すべてが返る。どちらも全件が `webUrl` を持つ。
  it("listTags(採番用)の取得件数が、これまでのままで、全件がリンクを持つ", async () => {
    const results = await runOnEach(async (adapter) => {
      await addRefRepository("many-tags", 0, 150)
      const tags = await adapter.listTags(ref("many-tags"))
      return {
        count: tags.length,
        allHaveWebUrl: tags.every((tag) => tag.webUrl !== undefined),
      }
    })
    expect(
      Object.fromEntries(results.map(({ kind, value }) => [kind, value])),
    ).toEqual({
      github: { count: 100, allHaveWebUrl: true },
      gitlab: { count: 150, allHaveWebUrl: true },
    })
  })
})

describe("契約: 書き込み", () => {
  it("createTag と createBranch が、対象ブランチの最新コミットにタグとブランチを作る", async () => {
    const created = sameOnAll(
      await runOnEach(async (adapter) => {
        const head = await adapter.findBranch(ref("billing-api"), "main")
        const tag = await adapter.createTag(
          ref("billing-api"),
          "v1.2.0",
          "main",
        )
        const mobileTag = await adapter.createTag(
          ref("mobile-bff"),
          "v0.9.0",
          "main",
        )
        const mobileMain = await adapter.findBranch(ref("mobile-bff"), "main")
        const branch = await adapter.createBranch(
          ref("billing-api"),
          "release/2026-08",
          "main",
        )
        return {
          head: neutralBranch(head),
          tag: { name: tag.name, commitSha: tag.commitSha },
          tagLinksToRef: tag.webUrl?.includes("/tree/v1.2.0") === true,
          mobileTag: { name: mobileTag.name, commitSha: mobileTag.commitSha },
          mobileMain: neutralBranch(mobileMain),
          branch: neutralBranch(branch),
          foundBranch: neutralBranch(
            await adapter.findBranch(ref("billing-api"), "release/2026-08"),
          ),
          tags: neutralTags(await adapter.listTags(ref("billing-api"))),
        }
      }),
    )

    expect(created.tag).toEqual({
      name: "v1.2.0",
      commitSha: created.head?.commitSha,
    })
    expect(created.tagLinksToRef).toBe(true)
    expect(created.mobileTag.commitSha).toBe(created.mobileMain?.commitSha)
    expect(created.branch).toEqual({
      name: "release/2026-08",
      commitSha: created.head?.commitSha,
      hasWebUrl: true,
    })
    expect(created.foundBranch).toEqual(created.branch)
    expect(created.tags.map((tag) => tag.name)).toContain("v1.2.0")
  })
})

describe("契約: 失敗の経路", () => {
  it("誤ったアクセストークンは unauthorized になる", async () => {
    const failures = sameOnAll(
      await runOnEach(
        async (adapter) => ({
          verifyConnection: await failureOf(() => adapter.verifyConnection()),
          listNamespaces: await failureOf(() => adapter.listNamespaces()),
        }),
        "wrong-token",
      ),
    )

    expect(failures).toEqual({
      verifyConnection: "ConnectionError:unauthorized",
      listNamespaces: "ConnectionError:unauthorized",
    })
  })

  it("無いブランチからは、ブランチもタグも作らない", async () => {
    const failures = sameOnAll(
      await runOnEach(async (adapter) => ({
        branch: await failureOf(() =>
          adapter.createBranch(ref("legacy-importer"), "release/x", "main"),
        ),
        tag: await failureOf(() =>
          adapter.createTag(ref("legacy-importer"), "v9.0.0", "main"),
        ),
      })),
    )

    expect(failures).toEqual({
      branch: "元ブランチがありません: main",
      tag: "対象ブランチがありません: main",
    })
  })

  it("同名のタグとブランチがあれば作らない", async () => {
    const failures = sameOnAll(
      await runOnEach(async (adapter) => ({
        tag: await failureOf(() =>
          adapter.createTag(ref("billing-api"), "v1.1.0", "main"),
        ),
        branch: await failureOf(() =>
          adapter.createBranch(ref("admin-portal"), "release/2026-07", "main"),
        ),
      })),
    )

    expect(failures).toEqual({
      tag: "同名のタグが既にあります: v1.1.0",
      branch: "同名のブランチが既にあります: release/2026-07",
    })
  })

  it("書き込みの権限が無いリポジトリでは、タグもブランチも作らない", async () => {
    const failures = sameOnAll(
      await runOnEach(async (adapter) => ({
        tag: await failureOf(() =>
          adapter.createTag(ref("payment-gateway"), "v3.1.0", "main"),
        ),
        branch: await failureOf(() =>
          adapter.createBranch(ref("payment-gateway"), "release/x", "main"),
        ),
        tagsAfter: neutralTags(await adapter.listTags(ref("payment-gateway"))),
      })),
    )

    expect(failures).toEqual({
      tag: "タグを作成する権限がありません(トークンの権限を確認してください)",
      branch:
        "ブランチを作成する権限がありません(トークンの権限を確認してください)",
      tagsAfter: [
        { name: "v3.0.0", commitSha: expect.stringMatching(/^[0-9a-f]{40}$/) },
      ],
    })
  })

  it("レートリミットに達した状態では、読み取りも書き込みも同じ種類と文面で失敗する", async () => {
    const failures = sameOnAll(
      await runOnEach(async (adapter) => {
        await control.setRateLimited(true)
        return {
          verifyConnection: await failureOf(() => adapter.verifyConnection()),
          read: await failureOf(() => adapter.listNamespaces()),
          write: await failureOf(() =>
            adapter.createTag(ref("billing-api"), "v9.9.0", "main"),
          ),
          writeMessage: await messageOf(() =>
            adapter.createTag(ref("billing-api"), "v9.9.0", "main"),
          ),
        }
      }),
    )

    expect(failures).toEqual({
      verifyConnection: "ConnectionError:rateLimited",
      read: "ConnectionError:rateLimited",
      write: "ConnectionError:rateLimited",
      writeMessage:
        "レートリミットに達しました(時間をおいて再実行してください)",
    })
  })

  it("GitLab は Retry-After: 60 を待たずに数秒以内で rateLimited を返す", async () => {
    await control.reset()
    await control.setRateLimited(true)
    const startedAt = Date.now()

    const failure = await failureOf(() =>
      adapterFor("gitlab").verifyConnection(),
    )

    expect(failure).toBe("ConnectionError:rateLimited")
    expect(Date.now() - startedAt).toBeLessThan(5000)
  })
})

describe("契約: 変更リクエスト", () => {
  const source = "release/2026-08"

  function request(overrides: { draft?: boolean; description?: string } = {}) {
    return {
      source,
      target: "main",
      title: "Release 2026-08",
      description: "本文 {date} はそのまま",
      draft: false,
      ...overrides,
    }
  }

  // webUrl はプラットフォームごとに形が違うので、取れたかどうかだけを比べる。
  function neutralChangeRequest(
    changeRequest:
      | { number: number; title: string; draft: boolean; webUrl?: string }
      | undefined,
  ) {
    if (changeRequest === undefined) return undefined
    return {
      number: changeRequest.number,
      title: changeRequest.title,
      draft: changeRequest.draft,
      hasWebUrl: changeRequest.webUrl !== undefined,
    }
  }

  it("createChangeRequest が番号とリンクを返し、作った後は検索で見つかる", async () => {
    const created = sameOnAll(
      await runOnEach(async (adapter) => {
        const normal = await adapter.createChangeRequest(
          ref("admin-portal"),
          request(),
        )
        const found = await adapter.findOpenChangeRequest(
          ref("admin-portal"),
          source,
          "main",
        )
        return {
          normal: neutralChangeRequest(normal),
          found: neutralChangeRequest(found),
        }
      }),
    )

    expect(created.normal).toEqual({
      number: 1,
      title: "Release 2026-08",
      draft: false,
      hasWebUrl: true,
    })
    expect(created.found).toEqual(created.normal)
  })

  it("下書きとして作ると、タイトルの本体はそのままで下書きになる", async () => {
    const created = sameOnAll(
      await runOnEach(async (adapter) =>
        neutralChangeRequest(
          await adapter.createChangeRequest(
            ref("admin-portal"),
            request({ draft: true }),
          ),
        ),
      ),
    )

    expect(created).toEqual({
      number: 1,
      title: "Release 2026-08",
      draft: true,
      hasWebUrl: true,
    })
  })

  it("findOpenChangeRequest が、同じ組のオープンな変更リクエストだけを返す", async () => {
    const found = sameOnAll(
      await runOnEach(async (adapter) => ({
        existing: neutralChangeRequest(
          await adapter.findOpenChangeRequest(
            ref("web-console"),
            source,
            "main",
          ),
        ),
        otherTarget: await adapter.findOpenChangeRequest(
          ref("web-console"),
          source,
          "develop",
        ),
        none: await adapter.findOpenChangeRequest(
          ref("admin-portal"),
          source,
          "main",
        ),
      })),
    )

    expect(found).toEqual({
      existing: {
        number: 1,
        title: "Dark mode",
        draft: true,
        hasWebUrl: true,
      },
      otherTarget: undefined,
      none: undefined,
    })
  })

  it("hasCommitsAhead が、差分の有無を返す", async () => {
    const ahead = sameOnAll(
      await runOnEach(async (adapter) => ({
        ahead: await adapter.hasCommitsAhead(
          ref("admin-portal"),
          source,
          "main",
        ),
        reverse: await adapter.hasCommitsAhead(
          ref("admin-portal"),
          "main",
          source,
        ),
        behind: await adapter.hasCommitsAhead(
          ref("admin-portal"),
          "release/2026-07",
          "main",
        ),
      })),
    )

    expect(ahead).toEqual({ ahead: true, reverse: false, behind: false })
  })

  it("compareRefs が、2点間のコミットの数・一覧・比較のページを返す", async () => {
    const compared = sameOnAll(
      await runOnEach(async (adapter) => {
        const billing = ref("billing-api")
        const toMain = await adapter.compareRefs(billing, "v1.1.0", "main")
        const between = await adapter.compareRefs(billing, "v1.0.0", "v1.1.0")
        const same = await adapter.compareRefs(billing, "main", "main")
        const neutral = (comparison: Comparison) => ({
          total: comparison.total,
          commits: comparison.commits.map(({ webUrl: _, ...commit }) => commit),
          hasWebUrl: comparison.webUrl !== undefined,
        })
        return {
          toMain: neutral(toMain),
          between: neutral(between),
          same: neutral(same),
          // webUrl はプラットフォームごとに形が違うので、比較のページを指すかだけを比べる。
          linksToComparePage: [toMain.webUrl, between.webUrl].every((url) =>
            /\/compare\//.test(url ?? ""),
          ),
          commitsHaveWebUrl: toMain.commits.every(
            (commit) => commit.webUrl !== undefined,
          ),
        }
      }),
    )

    expect(compared.toMain.total).toBe(3)
    expect(compared.toMain.commits.map((commit) => commit.title)).toEqual([
      "Change 6",
      "Change 7",
      "Change 8",
    ])
    expect(compared.toMain.commits[0]).toMatchObject({
      author: "Demo User",
      committedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    })
    expect(compared.between.total).toBe(2)
    expect(compared.same).toEqual({ total: 0, commits: [], hasWebUrl: true })
    expect(compared.linksToComparePage).toBe(true)
    expect(compared.commitsHaveWebUrl).toBe(true)
  })

  it("compareRefs は ref が無いと ConnectionError で失敗する", async () => {
    const failure = sameOnAll(
      await runOnEach((adapter) =>
        failureOf(() =>
          adapter.compareRefs(ref("billing-api"), "v9.9.9", "main"),
        ),
      ),
    )

    expect(failure).toMatch(/^ConnectionError:/)
  })

  it("ソースかターゲットが無いリポジトリでは、ブランチを引けず比較も失敗する", async () => {
    const missing = sameOnAll(
      await runOnEach(async (adapter) => ({
        source: await adapter.findBranch(ref("inventory-api"), source),
        target: await adapter.findBranch(ref("legacy-importer"), "main"),
        compare: await failureOf(() =>
          adapter.hasCommitsAhead(ref("inventory-api"), source, "main"),
        ),
      })),
    )

    expect(missing.source).toBeUndefined()
    expect(missing.target).toBeUndefined()
    expect(missing.compare).toMatch(/^ConnectionError:/)
  })

  it("同じ組のオープンな変更リクエストがあれば作らない", async () => {
    const failure = sameOnAll(
      await runOnEach((adapter) =>
        failureOf(() =>
          adapter.createChangeRequest(ref("web-console"), request()),
        ),
      ),
    )

    expect(failure).toBe(
      "同名の変更リクエストが既にあります: release/2026-08 → main",
    )
  })

  it("書き込みの権限が無いリポジトリでは作らない", async () => {
    const failure = sameOnAll(
      await runOnEach((adapter) =>
        failureOf(() =>
          adapter.createChangeRequest(ref("payment-gateway"), request()),
        ),
      ),
    )

    expect(failure).toBe(
      "変更リクエストを作成する権限がありません(トークンの権限を確認してください)",
    )
  })
})

describe("契約: CI 実行", () => {
  const BILLING = ref("billing-api")
  const SEARCH = ref("search-indexer")

  // リンクはプラットフォームごとに形が違うので、取れたかどうかだけを比べる。
  function neutralRun(run: { status: string; webUrl?: string } | undefined) {
    if (run === undefined) return undefined
    return { status: run.status, hasWebUrl: run.webUrl !== undefined }
  }

  async function startedInputs(name: string) {
    const runs = await control.ciRuns("acme-platform", name)
    return runs.at(-1)?.inputs
  }

  it("findLatestCiRun が、成功・失敗・実行中・実行なしを中立の状態で返す", async () => {
    const latest = sameOnAll(
      await runOnEach(async (adapter) => ({
        succeeded: neutralRun(await adapter.findLatestCiRun(BILLING, "main")),
        failed: neutralRun(
          await adapter.findLatestCiRun(ref("auth-service"), "main"),
        ),
        running: neutralRun(
          await adapter.findLatestCiRun(ref("notification-worker"), "main"),
        ),
        none: neutralRun(await adapter.findLatestCiRun(SEARCH, "main")),
        otherBranch: neutralRun(
          await adapter.findLatestCiRun(BILLING, "release/2026-08"),
        ),
      })),
    )

    expect(latest).toEqual({
      succeeded: { status: "succeeded", hasWebUrl: true },
      failed: { status: "failed", hasWebUrl: true },
      running: { status: "running", hasWebUrl: true },
      none: undefined,
      otherBranch: undefined,
    })
  })

  it("startCiRun がリンクを返し、直後の取得で直近の CiRun として読め、CiInput が渡る", async () => {
    const started = sameOnAll(
      await runOnEach(async (adapter) => {
        const result = await adapter.startCiRun(SEARCH, {
          ref: "main",
          workflow: "ci.yml",
          inputs: [
            { key: "ENV", value: "stg" },
            { key: "DEBUG", value: "1" },
          ],
        })
        return {
          ref: result.ref,
          hasWebUrl: result.webUrl !== undefined,
          latest: neutralRun(await adapter.findLatestCiRun(SEARCH, "main")),
          inputs: await startedInputs("search-indexer"),
        }
      }),
    )

    expect(started).toEqual({
      ref: "main",
      hasWebUrl: true,
      latest: { status: "waiting", hasWebUrl: true },
      inputs: { ENV: "stg", DEBUG: "1" },
    })
  })

  it("findWorkflow は、ワークフローの入力が要るプラットフォームだけが有無を答える", async () => {
    const results = await runOnEach(async (adapter) => ({
      existing: await adapter.findWorkflow(BILLING, "ci.yml"),
      missing: await adapter.findWorkflow(BILLING, "nothing.yml"),
    }))

    expect(results.map((result) => [result.kind, result.value])).toEqual([
      ["github", { existing: true, missing: false }],
      ["gitlab", { existing: true, missing: true }],
    ])
  })

  it("ブランチが無い・手動での開始を許さない・書き込みの権限が無いリポジトリでは、開始が失敗して分類が揃う", async () => {
    const failures = sameOnAll(
      await runOnEach(async (adapter) => {
        const start =
          (name: string, branch = "main") =>
          () =>
            adapter.startCiRun(ref(name), {
              ref: branch,
              workflow: "ci.yml",
              inputs: [],
            })
        return {
          missingBranch: withoutDetail(
            await failureOf(start("billing-api", "no-such-branch")),
          ),
          dispatchDisabled: await failureOf(start("inventory-api")),
          readOnly: await failureOf(start("payment-gateway")),
          readOnlyLatest: neutralRun(
            await adapter.findLatestCiRun(ref("payment-gateway"), "main"),
          ),
        }
      }),
    )

    expect(failures).toEqual({
      missingBranch: "CI の実行を開始できません(原文)",
      dispatchDisabled:
        "CI の実行を開始できません(CI の設定が手動での開始を許可していません)",
      readOnly:
        "CI の実行を開始する権限がありません(トークンの権限を確認してください)",
      readOnlyLatest: { status: "succeeded", hasWebUrl: true },
    })
  })
})

describe("契約: デフォルトブランチ変更", () => {
  async function defaultBranchOf(adapter: Adapter, name: string) {
    const rows = await repositoryRows(adapter, ACME_PLATFORM)
    return rows.find((row) => row.name === name)?.defaultBranch
  }

  it("setDefaultBranch が変更後の名前を返し、一覧のデフォルトブランチが変わる", async () => {
    const changed = sameOnAll(
      await runOnEach(async (adapter) => ({
        before: await defaultBranchOf(adapter, "mobile-bff"),
        returned: await adapter.setDefaultBranch(ref("mobile-bff"), "main"),
        after: await defaultBranchOf(adapter, "mobile-bff"),
      })),
    )

    expect(changed).toEqual({
      before: "develop",
      returned: "main",
      after: "main",
    })
  })

  it("ブランチが無いリポジトリでは変更せず、一覧のデフォルトブランチはそのまま", async () => {
    const failure = sameOnAll(
      await runOnEach(async (adapter) => ({
        failure: withoutDetail(
          await failureOf(() =>
            adapter.setDefaultBranch(ref("legacy-importer"), "main"),
          ),
        ),
        after: await defaultBranchOf(adapter, "legacy-importer"),
      })),
    )

    expect(failure).toEqual({
      failure: "デフォルトブランチを変更できません(原文)",
      after: "master",
    })
  })

  it("書き込みの権限が無いリポジトリでは変更しない", async () => {
    const failure = sameOnAll(
      await runOnEach(async (adapter) => ({
        failure: await failureOf(() =>
          adapter.setDefaultBranch(ref("payment-gateway"), "release/2026-08"),
        ),
        after: await defaultBranchOf(adapter, "payment-gateway"),
      })),
    )

    expect(failure).toEqual({
      failure:
        "デフォルトブランチを変更する権限がありません(トークンの権限を確認してください)",
      after: "main",
    })
  })
})

describe("契約: 想定内の「無い」の確認", () => {
  it("無いブランチと無いワークフローを引いても、コンソールに何も出力しない", async () => {
    consoleSpies.error.mockClear()
    consoleSpies.warn.mockClear()

    await runOnEach(async (adapter) => {
      await adapter.findBranch(ref("legacy-importer"), "main")
      await adapter.findWorkflow(ref("billing-api"), "nothing.yml")
    })

    expect(consoleSpies.error.mock.calls).toEqual([])
    expect(consoleSpies.warn.mock.calls).toEqual([])
  })
})

// ファイルの最後(すべてのシナリオのあと)に置く。
describe("契約: アダプタのメソッドの網羅", () => {
  it("アダプタのすべてのメソッドを、どれかのシナリオが両プラットフォームで呼んでいる", () => {
    const methods = methodNamesOf(
      createPlatformAdapter({
        endpoint: { kind: "github", baseUrl: platform.baseUrlOf("github") },
        token: platform.token,
      }),
    )
    expect(methods.length).toBeGreaterThan(0)
    for (const kind of PLATFORMS) {
      const called = calledMethods.get(kind) ?? new Set<string>()
      const notCalled = methods.filter((name) => !called.has(name))
      expect(
        notCalled,
        `${kind} で、どのシナリオからも呼ばれていないメソッド`,
      ).toEqual([])
    }
  })
})
