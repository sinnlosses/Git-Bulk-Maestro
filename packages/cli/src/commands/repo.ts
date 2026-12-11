import {
  type BulkOutcome,
  type BulkReport,
  changeRequestLabel,
  createPlatformAdapter,
  type Namespace,
  type PlatformAdapter,
  type PlatformKind,
  type RepositorySummary,
  repositoryPath,
} from "@git-bulk-maestro/core"
import type { Command } from "commander"
import { bulkGlobalOptionsOf } from "../bulkWrite"
import { loadConnection } from "../connection"
import { commandAction, type ExitCode, exitCodeForFailures } from "../exitCode"
import { resolveNamespace } from "../namespace"
import { printTable } from "../table"

function rowOf(outcome: BulkOutcome<RepositorySummary>): string[] {
  if (outcome.status === "fulfilled") {
    return [
      repositoryPath(outcome.repository),
      outcome.value.defaultBranch,
      String(outcome.value.openChangeRequestCount),
    ]
  }
  return [
    repositoryPath(outcome.repository),
    "-",
    `取得失敗: ${outcome.reason}`,
  ]
}

function printHumanReadable(
  kind: PlatformKind,
  report: BulkReport<RepositorySummary>,
): void {
  const header = [
    "リポジトリ",
    "デフォルトブランチ",
    `未対応の${changeRequestLabel(kind)}`,
  ]
  printTable([header, ...report.outcomes.map(rowOf)])
  console.log()
  console.log(`成功: ${report.succeeded} 件 / 失敗: ${report.failed} 件`)
}

function toJson(namespace: Namespace, report: BulkReport<RepositorySummary>) {
  return {
    namespace,
    succeeded: report.succeeded,
    failed: report.failed,
    repositories: report.outcomes.map((outcome) =>
      outcome.status === "fulfilled"
        ? {
            status: outcome.status,
            repository: outcome.repository,
            defaultBranch: outcome.value.defaultBranch,
            openChangeRequestCount: outcome.value.openChangeRequestCount,
          }
        : {
            status: outcome.status,
            repository: outcome.repository,
            reason: outcome.reason,
          },
    ),
  }
}

export default function registerRepoCommands(program: Command): void {
  const repo = program.command("repo").description("リポジトリに関する操作")

  repo
    .command("list")
    .description(
      "選択中 Namespace のリポジトリ一覧を表示する" +
        "(デフォルトブランチと未対応の変更リクエスト件数。ダッシュボード相当)",
    )
    .option("--json", "人間向けの表示ではなく JSON で出力する", false)
    .action(
      commandAction(async (options: { json: boolean }) => {
        const connection = loadConnection()
        return runRepoList(
          createPlatformAdapter(connection),
          connection.endpoint.kind,
          {
            namespacePath: bulkGlobalOptionsOf(program).namespacePath,
            json: options.json,
          },
        )
      }),
    )
}

export interface RepoListParams {
  namespacePath: string | undefined
  json: boolean
}

/** `gbm repo list` の本体。1件でも取得に失敗したら終了コード 2(読み取り操作の取得の失敗)。 */
export async function runRepoList(
  adapter: Pick<PlatformAdapter, "listNamespaces" | "listRepositories">,
  kind: PlatformKind,
  params: RepoListParams,
): Promise<ExitCode> {
  const namespace = await resolveNamespace(
    adapter.listNamespaces,
    params.namespacePath,
  )

  if (!params.json) console.log("取得中...")
  const report = await adapter.listRepositories(namespace)

  if (params.json) {
    console.log(JSON.stringify(toJson(namespace, report)))
  } else {
    printHumanReadable(kind, report)
  }
  return exitCodeForFailures(report.failed)
}
