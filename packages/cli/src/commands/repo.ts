import {
  type BulkOutcome,
  type BulkReport,
  type ColumnResult,
  changeRequestLabel,
  ciRunLabel,
  createPlatformAdapter,
  loadAllRepositoryExtras,
  type Namespace,
  type PlatformAdapter,
  type PlatformKind,
  type RepositoryExtras,
  type RepositorySummary,
  repositoryPath,
} from "@git-bulk-maestro/core"
import type { Command } from "commander"
import { bulkGlobalOptionsOf } from "../bulkWrite"
import { latestText } from "../ciText"
import { loadConnection } from "../connection"
import { commandAction, type ExitCode, exitCodeForFailures } from "../exitCode"
import { resolveNamespace } from "../namespace"
import { filterByRepos } from "../repositories"
import { printTable } from "../table"

/** 一覧の行ごとの、追加の取得の結果。一覧の取得に失敗した行は持たない。 */
type ExtrasByPath = ReadonlyMap<string, RepositoryExtras>

function columnText<T>(
  column: ColumnResult<T>,
  text: (value: T) => string,
): string {
  return column.status === "ok"
    ? text(column.value)
    : `取得失敗: ${column.reason}`
}

function columnJson<T, U>(
  column: ColumnResult<T>,
  json: (value: NonNullable<T>) => U,
): U | null | { error: string } {
  if (column.status === "failed") return { error: column.reason }
  return column.value === undefined || column.value === null
    ? null
    : json(column.value)
}

function hasExtrasFailure(extras: RepositoryExtras | undefined): boolean {
  return (
    extras !== undefined &&
    (extras.latestTag.status === "failed" ||
      extras.latestCi.status === "failed")
  )
}

function rowOf(
  outcome: BulkOutcome<RepositorySummary>,
  extras: RepositoryExtras | undefined,
): string[] {
  const path = repositoryPath(outcome.repository)
  if (outcome.status === "rejected" || extras === undefined) {
    const reason = outcome.status === "rejected" ? outcome.reason : "未取得"
    return [path, "-", "-", `取得失敗: ${reason}`, "-"]
  }
  return [
    path,
    outcome.value.defaultBranch,
    columnText(extras.latestTag, (tag) => tag?.name ?? "なし"),
    String(outcome.value.openChangeRequestCount),
    columnText(extras.latestCi, (run) => latestText(run, false)),
  ]
}

interface ListTotals {
  succeeded: number
  failed: number
}

/** 追加の取得に失敗した行も「失敗」に数える。 */
function totalsOf(
  report: BulkReport<RepositorySummary>,
  extras: ExtrasByPath,
): ListTotals {
  const extrasFailed = [...extras.values()].filter(hasExtrasFailure).length
  return {
    succeeded: report.succeeded - extrasFailed,
    failed: report.failed + extrasFailed,
  }
}

function printHumanReadable(
  kind: PlatformKind,
  report: BulkReport<RepositorySummary>,
  extras: ExtrasByPath,
  totals: ListTotals,
): void {
  const header = [
    "リポジトリ",
    "デフォルトブランチ",
    "最新タグ",
    `未対応の${changeRequestLabel(kind)}`,
    `直近の${ciRunLabel(kind)}`,
  ]
  printTable([
    header,
    ...report.outcomes.map((outcome) =>
      rowOf(outcome, extras.get(repositoryPath(outcome.repository))),
    ),
  ])
  console.log()
  console.log(`成功: ${totals.succeeded} 件 / 失敗: ${totals.failed} 件`)
}

function toJson(
  namespace: Namespace,
  report: BulkReport<RepositorySummary>,
  extras: ExtrasByPath,
  totals: ListTotals,
) {
  return {
    namespace,
    succeeded: totals.succeeded,
    failed: totals.failed,
    repositories: report.outcomes.map((outcome) => {
      if (outcome.status === "rejected") {
        return {
          status: outcome.status,
          repository: outcome.repository,
          reason: outcome.reason,
        }
      }
      const row = extras.get(repositoryPath(outcome.repository))
      return {
        status: outcome.status,
        repository: outcome.repository,
        webUrl: outcome.value.webUrl ?? null,
        defaultBranch: outcome.value.defaultBranch,
        openChangeRequestCount: outcome.value.openChangeRequestCount,
        latestTag:
          row === undefined
            ? { error: "未取得" }
            : columnJson(row.latestTag, (tag) => ({
                name: tag.name,
                webUrl: tag.webUrl ?? null,
              })),
        latestCi:
          row === undefined
            ? { error: "未取得" }
            : columnJson(row.latestCi, (run) => ({
                status: run.status,
                webUrl: run.webUrl ?? null,
              })),
      }
    }),
  }
}

export default function registerRepoCommands(program: Command): void {
  const repo = program.command("repo").description("リポジトリに関する操作")

  repo
    .command("list")
    .description(
      "選択中 Namespace のリポジトリ一覧を表示する" +
        "(デフォルトブランチ・最新タグ・未対応の変更リクエスト件数・直近の CI。ダッシュボード相当)",
    )
    .option("--json", "人間向けの表示ではなく JSON で出力する", false)
    .addHelpText(
      "after",
      "\n例:\n  gbm repo list --namespace acme-platform [--repos a,b] [--json]",
    )
    .action(
      commandAction(async (options: { json: boolean }) => {
        const connection = loadConnection()
        return runRepoList(
          createPlatformAdapter(connection),
          connection.endpoint.kind,
          {
            namespacePath: bulkGlobalOptionsOf(program).namespacePath,
            reposOption: bulkGlobalOptionsOf(program).reposOption,
            json: options.json,
          },
        )
      }),
    )
}

/** `--repos` に挙げたリポジトリの行だけを残し、件数も絞ったあとの行で数え直す。 */
function narrowReport(
  report: BulkReport<RepositorySummary>,
  reposOption: string | undefined,
): BulkReport<RepositorySummary> {
  const kept = new Set(
    filterByRepos(
      report.outcomes.map((outcome) => outcome.repository),
      reposOption,
    ),
  )
  const outcomes = report.outcomes.filter((outcome) =>
    kept.has(outcome.repository),
  )
  const failed = outcomes.filter(
    (outcome) => outcome.status === "rejected",
  ).length
  return { outcomes, succeeded: outcomes.length - failed, failed }
}

export interface RepoListParams {
  namespacePath: string | undefined
  reposOption: string | undefined
  json: boolean
}

/**
 * `gbm repo list` の本体。一覧の取得に失敗した行か、最新タグ・直近の CI の取得に失敗した行が
 * 1件でもあれば終了コード 2(読み取り操作の取得の失敗)。
 */
export async function runRepoList(
  adapter: Pick<
    PlatformAdapter,
    "listNamespaces" | "listRepositories" | "listTags" | "findLatestCiRun"
  >,
  kind: PlatformKind,
  params: RepoListParams,
): Promise<ExitCode> {
  const namespace = await resolveNamespace(
    adapter.listNamespaces,
    params.namespacePath,
  )

  if (!params.json) console.log("取得中...")
  const report = narrowReport(
    await adapter.listRepositories(namespace),
    params.reposOption,
  )

  const extras = new Map<string, RepositoryExtras>()
  await loadAllRepositoryExtras(
    adapter,
    report.outcomes.flatMap((outcome) =>
      outcome.status === "fulfilled" ? [outcome.value] : [],
    ),
    (summary, loaded) => extras.set(repositoryPath(summary.repository), loaded),
  )

  const totals = totalsOf(report, extras)
  if (params.json) {
    console.log(JSON.stringify(toJson(namespace, report, extras, totals)))
  } else if (report.outcomes.length === 0) {
    console.log("対象リポジトリがありません。")
  } else {
    printHumanReadable(kind, report, extras, totals)
  }
  return exitCodeForFailures(totals.failed)
}
