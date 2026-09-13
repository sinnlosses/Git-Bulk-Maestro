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

function formatNamespaceCandidates(namespaces: readonly Namespace[]): string {
  return namespaces
    .map((namespace) => `  - ${namespace.path}(${namespace.label})`)
    .join("\n")
}

// `--namespace` は文字列1つなので、実体は `listNamespaces()` の結果を `path` で名前引きして
// 求める。見つからない場合は候補を出して終了する(対話プロンプトは持たない、CLIの方針)。
async function resolveNamespace(
  listNamespaces: () => Promise<Namespace[]>,
  namespacePath: string | undefined,
): Promise<Namespace> {
  const namespaces = await listNamespaces()

  if (namespacePath === undefined) {
    console.error(
      [
        "--namespace を指定してください。指定できる Namespace:",
        formatNamespaceCandidates(namespaces),
      ].join("\n"),
    )
    process.exit(1)
  }

  const namespace = namespaces.find(
    (candidate) => candidate.path === namespacePath,
  )
  if (namespace === undefined) {
    console.error(
      [
        `Namespace "${namespacePath}" が見つかりません。指定できる Namespace:`,
        formatNamespaceCandidates(namespaces),
      ].join("\n"),
    )
    process.exit(1)
  }

  return namespace
}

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

// 全角文字は端末上で2桁ぶんの幅を取るため、文字数で詰める `padEnd` では列が揃わない。
const WIDE_CHARACTER =
  /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/

function displayWidth(text: string): number {
  return [...text].reduce(
    (width, character) => width + (WIDE_CHARACTER.test(character) ? 2 : 1),
    0,
  )
}

function padCell(text: string, width: number): string {
  return text + " ".repeat(Math.max(0, width - displayWidth(text)))
}

function printTable(rows: readonly (readonly string[])[]): void {
  const header = rows[0]
  if (header === undefined) return

  const widths = header.map((_, columnIndex) =>
    Math.max(...rows.map((row) => displayWidth(row[columnIndex] ?? ""))),
  )

  for (const row of rows) {
    console.log(
      row
        .map((cell, columnIndex) => padCell(cell, widths[columnIndex] ?? 0))
        .join("  "),
    )
  }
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
