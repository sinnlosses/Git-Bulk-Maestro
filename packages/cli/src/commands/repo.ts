import {
  type BulkOutcome,
  type BulkReport,
  ConnectionError,
  changeRequestLabel,
  createPlatformAdapter,
  type Namespace,
  type PlatformKind,
  type RepositorySummary,
  repositoryPath,
} from "@git-bulk-maestro/core"
import type { Command } from "commander"
import { loadConnectionOrExit } from "../connection"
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
    .action(async (options: { json: boolean }) => {
      const globalOptions = program.opts()
      const namespacePath =
        typeof globalOptions.namespace === "string"
          ? globalOptions.namespace
          : undefined

      const connection = loadConnectionOrExit()
      const adapter = createPlatformAdapter(connection)

      try {
        const namespace = await resolveNamespace(
          adapter.listNamespaces,
          namespacePath,
        )

        if (!options.json) console.log("取得中...")
        const report = await adapter.listRepositories(namespace)

        if (options.json) {
          console.log(JSON.stringify(toJson(namespace, report)))
        } else {
          printHumanReadable(connection.endpoint.kind, report)
        }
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
