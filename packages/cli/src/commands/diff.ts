import {
  type BulkOutcome,
  buildDiffCsv,
  buildDiffMarkdown,
  computeDiffRow,
  createPlatformAdapter,
  type DiffRow,
  describeDiffStatus,
  type PlatformAdapter,
  parseRefSpec,
  type RefSpec,
  repositoryPath,
  runBulk,
} from "@git-conductor/core"
import type { Command } from "commander"
import { z } from "zod"
import { bulkGlobalOptionsOf, rejectedToJson } from "../bulkWrite"
import { loadConnection } from "../connection"
import {
  commandAction,
  type ExitCode,
  exitCodeForFailures,
  UsageError,
} from "../exitCode"
import { selectTargetRepositories } from "../repositories"
import { printTable } from "../table"

// `PlatformAdapter` のうち `diff` が使うメソッドをまとめた型。
export type DiffAdapter = Pick<
  PlatformAdapter,
  | "listNamespaces"
  | "listRepositories"
  | "listTags"
  | "listTagsContaining"
  | "findBranch"
  | "compareRefs"
>

const diffFormatSchema = z.enum(["table", "markdown", "csv"])
type DiffFormat = z.infer<typeof diffFormatSchema>

const DEFAULT_BASE = "@latest-tag"
const DEFAULT_HEAD = "@default"

export interface DiffParams {
  namespacePath: string | undefined
  reposOption: string | undefined
  concurrency: number
  /** `--base` の文字列。省略時は `@latest-tag`。 */
  base: string | undefined
  /** `--head` の文字列。省略時は `@default`。 */
  head: string | undefined
  /** `--format` の文字列。省略時は `table`(`--json` との同時指定を見分けるため、未指定を持つ)。 */
  format: string | undefined
  json: boolean
}

function parseSpec(option: string, text: string): RefSpec {
  const parsed = parseRefSpec(text)
  if (parsed.status === "invalid") {
    throw new UsageError(`${option}: ${parsed.message}`)
  }
  return parsed.spec
}

function parseFormat(format: string | undefined, json: boolean): DiffFormat {
  if (format === undefined) return "table"
  if (json) {
    throw new UsageError("--json と --format は同時に指定できません")
  }
  const parsed = diffFormatSchema.safeParse(format)
  if (!parsed.success) {
    throw new UsageError(
      `--format は ${diffFormatSchema.options.join("・")} のいずれかを指定してください: ${format}`,
    )
  }
  return parsed.data
}

function tableRowOf(outcome: BulkOutcome<DiffRow>): string[] {
  const name = repositoryPath(outcome.repository)
  if (outcome.status === "rejected") {
    return [name, "-", "-", `取得失敗: ${outcome.reason}`]
  }
  const row = outcome.value
  const range = `${row.base ?? "-"} → ${row.head ?? "-"}`
  const count = row.status === "unavailable" ? "-" : `${row.comparison.total}`
  return [name, range, count, describeDiffStatus(row)]
}

function jsonRowOf(outcome: BulkOutcome<DiffRow>) {
  if (outcome.status === "rejected") {
    return rejectedToJson(outcome)
  }
  const row = outcome.value
  const common = {
    status: outcome.status,
    repository: outcome.repository,
    base: row.base ?? null,
    head: row.head ?? null,
    state: row.status,
  }
  if (row.status === "unavailable") {
    return {
      ...common,
      reason: row.reason,
      total: null,
      commits: [],
      webUrl: null,
    }
  }
  return {
    ...common,
    reason: null,
    total: row.comparison.total,
    commits: row.comparison.commits,
    webUrl: row.comparison.webUrl ?? null,
  }
}

/**
 * `gcon diff` の本体。比較できない行(ref が無い・タグが足りない)は結果であって失敗ではなく、
 * 終了コードに数えない。取得の失敗(通信・権限)だけが終了コード 2 になる。
 */
export async function runDiff(
  adapter: DiffAdapter,
  params: DiffParams,
): Promise<ExitCode> {
  const base = parseSpec("--base", params.base ?? DEFAULT_BASE)
  const head = parseSpec("--head", params.head ?? DEFAULT_HEAD)
  const format = parseFormat(params.format, params.json)

  // 標準出力が機械向けになるときは「取得中...」を出さない。
  const selection = await selectTargetRepositories(adapter, {
    namespacePath: params.namespacePath,
    reposOption: params.reposOption,
    json: params.json || format !== "table",
  })
  const report = await runBulk(
    selection.repositories,
    async (repository) => {
      const defaultBranch = selection.defaultBranches.get(
        repositoryPath(repository),
      )
      if (defaultBranch === undefined) {
        throw new Error(
          `デフォルトブランチを取得できません: ${repositoryPath(repository)}`,
        )
      }
      return computeDiffRow(adapter, repository, defaultBranch, base, head)
    },
    { concurrency: params.concurrency },
  )

  if (params.json) {
    console.log(
      JSON.stringify({
        namespace: selection.namespace,
        base: params.base ?? DEFAULT_BASE,
        head: params.head ?? DEFAULT_HEAD,
        succeeded: report.succeeded,
        failed: report.failed,
        repositories: report.outcomes.map(jsonRowOf),
      }),
    )
  } else if (format === "markdown") {
    console.log(buildDiffMarkdown(report.outcomes, { base, head }))
  } else if (format === "csv") {
    console.log(buildDiffCsv(report.outcomes))
  } else if (selection.repositories.length === 0) {
    console.log("対象リポジトリがありません。")
  } else {
    printTable([
      ["リポジトリ", "比較元 → 比較先", "コミット数", "状態"],
      ...report.outcomes.map(tableRowOf),
    ])
    console.log()
    console.log(`成功: ${report.succeeded} 件 / 失敗: ${report.failed} 件`)
  }
  return exitCodeForFailures(selection.listingFailed + report.failed)
}

interface DiffOptions {
  base: string | undefined
  head: string | undefined
  format: string | undefined
  json: boolean
}

export default function registerDiffCommands(program: Command): void {
  program
    .command("diff")
    .description("2つの ref の間のコミットを、リポジトリごとに一覧する")
    .option(
      "--base <ref>",
      `比較元(@default・@latest-tag[:<文字列>]・ブランチ名。既定: ${DEFAULT_BASE})`,
    )
    .option(
      "--head <ref>",
      `比較先(@default・@latest-tag[:<文字列>]・ブランチ名。既定: ${DEFAULT_HEAD})`,
    )
    .option(
      "--format <format>",
      `出力の形式(${diffFormatSchema.options.join("・")}。既定: table。--json とは同時に指定できない)`,
    )
    .option("--json", "人間向けの表示ではなく JSON で出力する", false)
    .addHelpText(
      "after",
      "\n例:\n  gcon diff --base @latest-tag --head @default --format markdown\n  gcon diff --base @latest-tag:build --head @default",
    )
    .action(
      commandAction(async (options: DiffOptions) => {
        const global = bulkGlobalOptionsOf(program)
        return runDiff(createPlatformAdapter(loadConnection()), {
          namespacePath: global.namespacePath,
          reposOption: global.reposOption,
          concurrency: global.concurrency,
          base: options.base,
          head: options.head,
          format: options.format,
          json: options.json,
        })
      }),
    )
}
