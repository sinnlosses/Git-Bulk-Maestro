import {
  type Branch,
  ConnectionError,
  createPlatformAdapter,
  latestReleaseTag,
  type Namespace,
  type PlatformKind,
  type RepositoryRef,
  type Tag,
} from "@git-bulk-maestro/core"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { type FakePlatform, startFakePlatform } from "./server"

// 実際のアダプタを偽プラットフォームに HTTP で接続し、同じシナリオを各プラットフォームで走らせて、
// 中立の型の結果が一致することを確かめる。

type Adapter = ReturnType<typeof createPlatformAdapter>

const PLATFORMS: readonly PlatformKind[] = ["github", "gitlab"]

let platform: FakePlatform

beforeAll(async () => {
  platform = await startFakePlatform()
})

afterAll(async () => {
  await platform.close()
})

function adapterFor(kind: PlatformKind, token = platform.token): Adapter {
  return createPlatformAdapter({
    endpoint: { kind, baseUrl: platform.baseUrlOf(kind) },
    token,
  })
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
    await fetch(`${platform.url}/_control/reset`, { method: "POST" })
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
 * 失敗の分類。`ConnectionError` はその種別、それ以外はアダプタが組み立てる理由の文のうち、
 * 可変の部分(`:`・`(` より後ろ。名前やプラットフォームの文言)を除いた頭。
 */
function classify(error: unknown): string {
  if (error instanceof ConnectionError) return `ConnectionError:${error.kind}`
  const message = error instanceof Error ? error.message : String(error)
  return message.split(/[:(]/)[0] ?? message
}

async function failureOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run()
  } catch (error) {
    return classify(error)
  }
  return "成功した"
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

  it("listTags がタグの名前とコミットを返す", async () => {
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
      branch: "元ブランチがありません",
      tag: "対象ブランチがありません",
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
      tag: "ConnectionError:unknown",
      branch: "同名のブランチが既にあります",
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
      tag: "ConnectionError:unauthorized",
      branch: "ブランチを作成する権限がありません",
      tagsAfter: [
        { name: "v3.0.0", commitSha: expect.stringMatching(/^[0-9a-f]{40}$/) },
      ],
    })
  })
})
