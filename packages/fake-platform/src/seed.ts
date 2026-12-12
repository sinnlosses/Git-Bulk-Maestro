/**
 * 偽プラットフォームの初期状態の宣言。
 *
 * リポジトリの履歴は既定ブランチの1本の直線で持ち、ほかのブランチとタグは「その直線の何件目の
 * コミットを指すか」(1起点)で宣言する。分岐した履歴が要る場面が出たら、
 * `repositorySeedSchema` に欄を足し、`state.ts` の `buildRepository()` で組み立てる(既定
 * ブランチより先のコミットを持つブランチは `aheadBranches`)。
 */

import { z } from "zod"

export const changeRequestSeedSchema = z.object({
  title: z.string(),
  /** 既定は `"open"`。 */
  state: z.enum(["open", "closed", "merged"]).optional(),
  /** 下書き(GitHub の draft、GitLab の Draft MR)。既定は `false`。 */
  draft: z.boolean().optional(),
  /** 既定は `feature-<番号>`。 */
  source: z.string().optional(),
  /** 既定は、リポジトリの既定ブランチ。 */
  target: z.string().optional(),
})
export type ChangeRequestSeed = z.infer<typeof changeRequestSeedSchema>

/**
 * CiRun の状態。プラットフォームごとの語(GitHub の `status` と `conclusion`、GitLab のパイプラインの
 * 状態)は、それぞれの面が写す。
 */
export const ciRunSeedStatusSchema = z.enum([
  "queued",
  "running",
  "success",
  "failed",
  "canceled",
])
export type CiRunSeedStatus = z.infer<typeof ciRunSeedStatusSchema>

/** 値は `history` の何件目(1起点)を指すか。 */
const positionMap = z.record(z.string(), z.int())

export const repositorySeedSchema = z.object({
  name: z.string(),
  defaultBranch: z.string(),
  /** 既定ブランチの履歴。古い順に並べたコミットのメッセージ。1件以上要る。 */
  history: z.array(z.string()).readonly(),
  /** 既定ブランチ以外のブランチ。 */
  branches: positionMap.optional(),
  /**
   * 既定ブランチの先頭から分かれ、既定ブランチに無いコミットを持つブランチ。値は、その
   * ブランチに積むコミットのメッセージ(古い順、1件以上)。
   */
  aheadBranches: z.record(z.string(), z.array(z.string())).optional(),
  /** 軽量タグ。 */
  tags: positionMap.optional(),
  changeRequests: z.array(changeRequestSeedSchema).optional(),
  /** `true` なら、このリポジトリへの書き込み(タグ・ブランチの作成)を権限の不足で拒む。 */
  readOnly: z.boolean().optional(),
  /** GitHub のワークフローのファイル名(例 `ci.yml`)。GitLab の面は読まない。 */
  workflows: z.array(z.string()).optional(),
  /** ブランチごとの CiRun の状態。直近から古い順に並べる。 */
  ciRuns: z.record(z.string(), z.array(ciRunSeedStatusSchema)).optional(),
  /** `true` なら、CI の手動での開始を許さない(GitHub は `workflow_dispatch` が無い、GitLab は CI 設定が無い)。 */
  ciDispatchDisabled: z.boolean().optional(),
})
export type RepositorySeed = z.infer<typeof repositorySeedSchema>

/**
 * Organization(グループ)の宣言。表示名は持たず、GitLab のグループの `name` も `path` と同じ値で
 * 返す(GitHub の organization-simple は表示名を持たないので、両方の面で同じ Namespace の一覧に
 * なるようにする)。
 */
export interface NamespaceSeed {
  /** API のパスに使う値。GitHub では Organization の login、GitLab ではグループの full_path。 */
  path: string
  repositories: readonly RepositorySeed[]
}

export interface PlatformSeed {
  /** 接続したユーザー。そのユーザー自身の Namespace のリポジトリも持つ。 */
  user: {
    username: string
    name: string
    repositories: readonly RepositorySeed[]
  }
  /** GitHub の Organization、GitLab のグループとして見える Namespace。 */
  organizations: readonly NamespaceSeed[]
}

function history(count: number): string[] {
  return Array.from({ length: count }, (_, index) =>
    index === 0 ? "Initial commit" : `Change ${index + 1}`,
  )
}

/** `bulk/001` 形の名前のブランチ `count` 件。すべて履歴の1件目を指す。 */
function bulkBranches(count: number): Record<string, number> {
  return Object.fromEntries(
    Array.from({ length: count }, (_, index) => [
      `bulk/${String(index + 1).padStart(3, "0")}`,
      1,
    ]),
  )
}

function openChangeRequests(count: number): ChangeRequestSeed[] {
  return Array.from({ length: count }, (_, index) => ({
    title: `Improvement ${index + 1}`,
  }))
}

/**
 * 既定の種データ。各リポジトリの特徴はパッケージの README.md の一覧が持つ。
 * 変えたら README.md の一覧も合わせる。
 */
export const DEFAULT_SEED: PlatformSeed = {
  user: {
    username: "demo-user",
    name: "Demo User",
    repositories: [
      {
        name: "dotfiles",
        defaultBranch: "main",
        history: history(3),
        tags: { "v0.1.0": 2 },
      },
      {
        name: "playground",
        defaultBranch: "main",
        history: history(1),
      },
    ],
  },
  organizations: [
    {
      path: "acme-platform",
      repositories: [
        {
          name: "billing-api",
          defaultBranch: "main",
          history: history(8),
          workflows: ["ci.yml"],
          ciRuns: { main: ["success", "failed"] },
          tags: { "v1.0.0": 3, "v1.1.0": 5 },
          changeRequests: [
            ...openChangeRequests(3),
            { title: "WIP: invoice export", draft: true },
            { title: "Retry webhook delivery", state: "closed" },
            { title: "Bump dependencies", state: "merged" },
          ],
        },
        {
          name: "auth-service",
          defaultBranch: "main",
          history: history(5),
          workflows: ["ci.yml"],
          ciRuns: { main: ["failed", "success"] },
          tags: { "v2.2.0": 3, "v2.3.0": 5 },
          changeRequests: openChangeRequests(1),
        },
        {
          name: "web-console",
          defaultBranch: "main",
          history: history(6),
          tags: { "v0.9.0": 2, "v1.0.0": 4 },
          aheadBranches: { "release/2026-08": ["Prepare dark mode release"] },
          changeRequests: [
            {
              title: "Dark mode",
              draft: true,
              source: "release/2026-08",
              target: "main",
            },
          ],
        },
        {
          name: "notification-worker",
          defaultBranch: "main",
          history: history(5),
          workflows: ["ci.yml"],
          ciRuns: { main: ["running", "success"] },
          tags: { "v1.2.0": 4 },
          changeRequests: openChangeRequests(2),
        },
        {
          name: "search-indexer",
          defaultBranch: "main",
          history: history(4),
          workflows: ["ci.yml"],
          tags: { "v0.3.1": 2 },
        },
        {
          name: "payment-gateway",
          defaultBranch: "main",
          history: history(7),
          tags: { "v3.0.0": 5 },
          aheadBranches: { "release/2026-08": ["Prepare gateway release"] },
          changeRequests: openChangeRequests(5),
          readOnly: true,
          workflows: ["ci.yml"],
          ciRuns: { main: ["success"] },
        },
        {
          name: "inventory-api",
          defaultBranch: "main",
          history: history(3),
          workflows: ["ci.yml"],
          ciDispatchDisabled: true,
        },
        {
          name: "report-batch",
          defaultBranch: "main",
          history: history(4),
          tags: { "nightly-20260601": 2, stable: 3 },
          changeRequests: openChangeRequests(1),
        },
        {
          name: "admin-portal",
          defaultBranch: "main",
          history: history(6),
          branches: { "release/2026-07": 5, ...bulkBranches(101) },
          aheadBranches: {
            "release/2026-08": ["Prepare release 2026-08", "Fix release notes"],
          },
          tags: { "v1.4.0": 4 },
        },
        {
          name: "mobile-bff",
          defaultBranch: "develop",
          history: history(7),
          branches: { main: 5 },
          tags: { "v0.8.0": 5 },
          changeRequests: [
            ...openChangeRequests(4),
            { title: "Draft: GraphQL gateway", draft: true },
          ],
        },
        {
          name: "legacy-importer",
          defaultBranch: "master",
          history: history(4),
          tags: { "v1.0.0": 3 },
        },
        {
          name: "feature-flags",
          defaultBranch: "main",
          history: history(5),
          tags: { "v1.0.0": 2, "v1.1.0-rc.1": 4 },
          changeRequests: openChangeRequests(2),
        },
      ],
    },
    {
      path: "acme-labs",
      repositories: [
        {
          name: "prototype-ui",
          defaultBranch: "main",
          history: history(3),
          tags: { "v0.1.0": 2 },
        },
        {
          name: "ml-sandbox",
          defaultBranch: "main",
          history: history(2),
        },
        {
          name: "edge-proxy",
          defaultBranch: "main",
          history: history(4),
          tags: { "v0.2.0": 4 },
          changeRequests: openChangeRequests(1),
        },
      ],
    },
  ],
}
