import {
  type BulkOutcome,
  type BulkReport,
  ConnectionError,
  createPlatformAdapter,
  evaluateTagPrecheck,
  latestReleaseTag,
  type Namespace,
  type PatternResolution,
  type PlatformAdapter,
  type RepositoryRef,
  type RepositorySummary,
  repositoryPath,
  resolvePattern,
  runBulk,
  type Tag,
  type TagPrecheckResult,
} from "@git-bulk-maestro/core"
import type { Command } from "commander"
import { loadConnectionOrExit } from "../connection"
import { resolveNamespace } from "../namespace"
import { printTable } from "../table"

// `tag create` が読み取りに使うメソッドだけを型として要求する。書き込み(createTag)は
// 別に絞って受け取るため、関数ごとに必要な最小限だけを Pick する。
type ReadAdapter = Pick<PlatformAdapter, "listTags" | "hasCommitsSince">
type WriteAdapter = Pick<PlatformAdapter, "createTag">

// タグ作成の対象1リポジトリぶんのプレビュー行。
interface TagPreviewRow {
  repository: RepositoryRef
  latestTag: Tag | undefined
  newTagResolution: PatternResolution
  hasTargetBranch: boolean
  precheck: TagPrecheckResult
}

// `PlatformAdapter` には対象ブランチの有無だけを読み取り専用で確かめる手段が無い
// (`hasCommitsSince` は比較対象のタグが必須で、書き込み時の存在確認は `createTag` の中に
// しか無い)。ここでは既存タグがある場合に限り `hasCommitsSince` を試し、失敗を
// 「対象ブランチが無い」とみなす。既存タグが無いリポジトリではこの判定自体ができない
// (実行時に `createTag` が同じ理由で失敗する)。
async function computeRow(
  adapter: ReadAdapter,
  repository: RepositoryRef,
  ref: string,
  pattern: string,
  now: Date,
): Promise<TagPreviewRow> {
  const existingTags = await adapter.listTags(repository)
  const latestTag = latestReleaseTag(existingTags)
  const newTagResolution = resolvePattern(
    pattern,
    repository,
    existingTags,
    now,
  )

  let hasTargetBranch = true
  let hasCommitsSinceLatestTag = true
  if (latestTag !== undefined) {
    try {
      hasCommitsSinceLatestTag = await adapter.hasCommitsSince(
        repository,
        latestTag,
        ref,
      )
    } catch {
      hasTargetBranch = false
    }
  }

  const precheck = evaluateTagPrecheck({
    repository,
    existingTags,
    nameResolution: newTagResolution,
    hasTargetBranch,
    hasCommitsSinceLatestTag,
  })

  return { repository, latestTag, newTagResolution, hasTargetBranch, precheck }
}

function loadPreviewReport(
  adapter: ReadAdapter,
  repositories: readonly RepositoryRef[],
  ref: string,
  pattern: string,
  now: Date,
  concurrency: number,
): Promise<BulkReport<TagPreviewRow>> {
  return runBulk(
    repositories,
    (repository) => computeRow(adapter, repository, ref, pattern, now),
    { concurrency },
  )
}

type FulfilledOutcome<T> = Extract<BulkOutcome<T>, { status: "fulfilled" }>
type RejectedOutcome<T> = Extract<BulkOutcome<T>, { status: "rejected" }>

function isFulfilled<T>(
  outcome: BulkOutcome<T>,
): outcome is FulfilledOutcome<T> {
  return outcome.status === "fulfilled"
}

function fulfilledRows(report: BulkReport<TagPreviewRow>): TagPreviewRow[] {
  return report.outcomes.filter(isFulfilled).map((outcome) => outcome.value)
}

// 「同名のタグがある」「自動採番できない」は既定・オプションによらず常に除外する。
// 「差分がない」は既定で除外し、`--include-unchanged` を付けたときだけ対象に含める
// (`docs/requirements.md`「タグ作成 / 一覧」)。
function isTarget(row: TagPreviewRow, includeUnchanged: boolean): boolean {
  if (row.precheck.status === "duplicate-tag-name") return false
  if (row.precheck.status === "cannot-resolve-name") return false
  if (
    row.precheck.status === "no-commits-since-latest-tag" &&
    !includeUnchanged
  ) {
    return false
  }
  return true
}

// 事前チェックの結果を日本語の短い文にする(表示の責務はCLI側に置く)。
function describePrecheck(result: TagPrecheckResult): string {
  switch (result.status) {
    case "clear":
      return "問題なし"
    case "duplicate-tag-name":
      return `同名のタグがあります: ${result.name}`
    case "no-commits-since-latest-tag":
      return "差分がありません"
    case "cannot-resolve-name":
      return result.reason
  }
}

function repositoryCell(row: TagPreviewRow): string {
  const path = repositoryPath(row.repository)
  return row.hasTargetBranch ? path : `${path} [警告: 対象ブランチなし]`
}

function previewRowCells(row: TagPreviewRow): string[] {
  return [
    repositoryCell(row),
    row.latestTag?.name ?? "-",
    row.newTagResolution.status === "resolved"
      ? row.newTagResolution.value
      : "-",
    describePrecheck(row.precheck),
  ]
}

function rejectedRowCells(outcome: RejectedOutcome<TagPreviewRow>): string[] {
  return [
    repositoryPath(outcome.repository),
    "-",
    "-",
    `取得失敗: ${outcome.reason}`,
  ]
}

function printPreview(
  report: BulkReport<TagPreviewRow>,
  includeUnchanged: boolean,
): void {
  const header = ["リポジトリ", "最新タグ", "新しいタグ", "状態"]
  const rows = report.outcomes.map((outcome) =>
    outcome.status === "fulfilled"
      ? previewRowCells(outcome.value)
      : rejectedRowCells(outcome),
  )
  printTable([header, ...rows])

  const rowsOnly = fulfilledRows(report)
  const targetCount = rowsOnly.filter((row) =>
    isTarget(row, includeUnchanged),
  ).length
  const excludedCount = rowsOnly.length - targetCount

  console.log()
  console.log(
    `対象: ${targetCount} 件 / 除外: ${excludedCount} 件 / 取得失敗: ${report.failed} 件`,
  )
}

function printCreateResult(report: BulkReport<Tag>): void {
  const header = ["リポジトリ", "結果"]
  const rows = report.outcomes.map((outcome) =>
    outcome.status === "fulfilled"
      ? [repositoryPath(outcome.repository), `作成: ${outcome.value.name}`]
      : [repositoryPath(outcome.repository), `失敗: ${outcome.reason}`],
  )
  printTable([header, ...rows])
  console.log()
  console.log(`成功: ${report.succeeded} 件 / 失敗: ${report.failed} 件`)
}

function precheckToJson(result: TagPrecheckResult) {
  return { ...result, description: describePrecheck(result) }
}

function previewRowToJson(row: TagPreviewRow) {
  return {
    status: "fulfilled" as const,
    repository: row.repository,
    latestTag: row.latestTag ?? null,
    newTagResolution: row.newTagResolution,
    hasTargetBranch: row.hasTargetBranch,
    precheck: precheckToJson(row.precheck),
    isTarget: isTarget(row, false),
    isTargetIncludingUnchanged: isTarget(row, true),
  }
}

function toJson(
  namespace: Namespace,
  ref: string,
  pattern: string,
  now: Date,
  includeUnchanged: boolean,
  previewReport: BulkReport<TagPreviewRow>,
  createReport: BulkReport<Tag> | undefined,
) {
  return {
    namespace,
    ref,
    pattern,
    now: now.toISOString(),
    includeUnchanged,
    preview: {
      succeeded: previewReport.succeeded,
      failed: previewReport.failed,
      rows: previewReport.outcomes.map((outcome) =>
        outcome.status === "fulfilled"
          ? previewRowToJson(outcome.value)
          : {
              status: outcome.status,
              repository: outcome.repository,
              reason: outcome.reason,
            },
      ),
    },
    result:
      createReport === undefined
        ? null
        : {
            succeeded: createReport.succeeded,
            failed: createReport.failed,
            outcomes: createReport.outcomes.map((outcome) =>
              outcome.status === "fulfilled"
                ? {
                    status: outcome.status,
                    repository: outcome.repository,
                    tag: outcome.value,
                  }
                : {
                    status: outcome.status,
                    repository: outcome.repository,
                    reason: outcome.reason,
                  },
            ),
          },
  }
}

// 対象行にタグを作る。名前は事前チェックを通った(= 解決済みの)行だけを渡す前提。
async function createTagsForRows(
  adapter: WriteAdapter,
  ref: string,
  rows: readonly TagPreviewRow[],
  concurrency: number,
): Promise<BulkReport<Tag>> {
  const repositories = rows.map((row) => row.repository)
  const resolutions = new Map(
    rows.map((row) => [row.repository.name, row.newTagResolution]),
  )

  return runBulk(
    repositories,
    async (repository) => {
      const resolution = resolutions.get(repository.name)
      if (resolution === undefined || resolution.status !== "resolved") {
        throw new Error(`作成するタグ名が決まっていません: ${repository.name}`)
      }
      return adapter.createTag(repository, resolution.value, ref)
    },
    { concurrency },
  )
}

// `--repos` はカンマ区切りのリポジトリ名(namespace を含まない)で絞り込む。名前引きは
// `RepositoryRef.name` に対して行う。
function filterByRepos(
  repositories: readonly RepositoryRef[],
  reposOption: string | undefined,
): RepositoryRef[] {
  if (reposOption === undefined) return [...repositories]

  const names = new Set(
    reposOption
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name.length > 0),
  )

  const matched = repositories.filter((repository) =>
    names.has(repository.name),
  )

  const matchedNames = new Set(matched.map((repository) => repository.name))
  const unknown = [...names].filter((name) => !matchedNames.has(name))
  if (unknown.length > 0) {
    console.error(
      `--repos に指定した次の名前は Namespace 内に見つかりません: ${unknown.join(", ")}`,
    )
  }

  return matched
}

// `PlatformAdapter` のうち `tag create` が使うメソッドをまとめた型。テストでは
// commander や実接続を介さず、この型を満たすフェイクを直接渡して検証する。
export type TagCreateAdapter = Pick<
  PlatformAdapter,
  | "listNamespaces"
  | "listRepositories"
  | "listTags"
  | "hasCommitsSince"
  | "createTag"
>

export interface TagCreateParams {
  namespacePath: string | undefined
  reposOption: string | undefined
  ref: string
  pattern: string
  json: boolean
  includeUnchanged: boolean
  dryRun: boolean
  concurrency: number
}

/**
 * `gbm tag create` の本体。commander のオプション解決とプラットフォーム接続の組み立ては
 * 呼び出し側(`registerTagCommands`)が済ませ、ここでは `PlatformAdapter` 越しにしか
 * プラットフォームへ触らない。`--dry-run` のときは `adapter.createTag` を一切呼ばずに返る。
 */
export async function runTagCreate(
  adapter: TagCreateAdapter,
  params: TagCreateParams,
): Promise<void> {
  const namespace = await resolveNamespace(
    adapter.listNamespaces,
    params.namespacePath,
  )

  if (!params.json) console.log("取得中...")
  const repositoriesReport = await adapter.listRepositories(namespace)
  const listedRepositories = fulfilledRowsOfRepositories(repositoriesReport)
  const targetRepositories = filterByRepos(
    listedRepositories,
    params.reposOption,
  )

  if (targetRepositories.length === 0) {
    if (params.json) {
      console.log(
        JSON.stringify(
          toJson(
            namespace,
            params.ref,
            params.pattern,
            new Date(),
            params.includeUnchanged,
            { outcomes: [], succeeded: 0, failed: 0 },
            undefined,
          ),
        ),
      )
    } else {
      console.log("対象リポジトリがありません。")
    }
    return
  }

  // 一覧にプレビューを出す時点の日時をここで1回だけ作り、実行まで同じ値を使う
  // (`docs/requirements.md`「タグ作成 / 日時」。--dry-run と本実行で値が揺れないため)。
  const now = new Date()

  const previewReport = await loadPreviewReport(
    adapter,
    targetRepositories,
    params.ref,
    params.pattern,
    now,
    params.concurrency,
  )

  if (params.dryRun) {
    if (params.json) {
      console.log(
        JSON.stringify(
          toJson(
            namespace,
            params.ref,
            params.pattern,
            now,
            params.includeUnchanged,
            previewReport,
            undefined,
          ),
        ),
      )
    } else {
      printPreview(previewReport, params.includeUnchanged)
    }
    return
  }

  const rowsToCreate = fulfilledRows(previewReport).filter((row) =>
    isTarget(row, params.includeUnchanged),
  )
  const createReport = await createTagsForRows(
    adapter,
    params.ref,
    rowsToCreate,
    params.concurrency,
  )

  if (params.json) {
    console.log(
      JSON.stringify(
        toJson(
          namespace,
          params.ref,
          params.pattern,
          now,
          params.includeUnchanged,
          previewReport,
          createReport,
        ),
      ),
    )
  } else {
    printPreview(previewReport, params.includeUnchanged)
    console.log()
    printCreateResult(createReport)
  }
}

interface TagCreateOptions {
  ref: string
  pattern: string
  json: boolean
  includeUnchanged: boolean
}

export default function registerTagCommands(program: Command): void {
  const tag = program.command("tag").description("タグに関する操作")

  tag
    .command("create")
    .description(
      "パターンから解決した名前で、対象ブランチの最新コミットに軽量タグを作成する",
    )
    .requiredOption("--ref <branch>", "タグを打つ対象ブランチ")
    .requiredOption(
      "--pattern <pattern>",
      "タグ名のパターン(例: 'v{next-patch}')",
    )
    .option("--json", "人間向けの表示ではなく JSON で出力する", false)
    .option(
      "--include-unchanged",
      "最新タグ以降にコミットが無いリポジトリも対象に含める",
      false,
    )
    .action(async (options: TagCreateOptions) => {
      const globalOptions = program.opts()
      const namespacePath =
        typeof globalOptions.namespace === "string"
          ? globalOptions.namespace
          : undefined
      const reposOption =
        typeof globalOptions.repos === "string"
          ? globalOptions.repos
          : undefined
      const dryRun = globalOptions.dryRun === true
      const concurrency =
        typeof globalOptions.concurrency === "number"
          ? globalOptions.concurrency
          : 8

      const connection = loadConnectionOrExit()
      const adapter = createPlatformAdapter(connection)

      try {
        await runTagCreate(adapter, {
          namespacePath,
          reposOption,
          ref: options.ref,
          pattern: options.pattern,
          json: options.json,
          includeUnchanged: options.includeUnchanged,
          dryRun,
          concurrency,
        })
      } catch (error) {
        // 接続自体の失敗(認証切れ・到達不可)はプラットフォームAPI呼び出しの中で起きる。
        // ConnectionConfigError と同じく、スタックトレースではなく理由だけを見せて終了する。
        if (error instanceof ConnectionError) {
          console.error(error.message)
          process.exit(1)
        }
        throw error
      }
    })
}

// `listRepositories()` は `RepositorySummary`(デフォルトブランチ・変更リクエスト件数つき)を
// 返すが、タグ作成では `RepositoryRef` だけが要る。1件の取得に失敗した行(rejected)は、
// リポジトリ自体が存在するかどうかに関わらずここで除外する(core にリポジトリ参照だけを返す
// 軽量な一覧関数が無いための制約。詳しくは報告を参照)。
function fulfilledRowsOfRepositories(
  report: BulkReport<RepositorySummary>,
): RepositoryRef[] {
  return report.outcomes
    .filter(isFulfilled)
    .map((outcome) => outcome.repository)
}
