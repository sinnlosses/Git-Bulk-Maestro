import {
  type Branch,
  type BranchPreviewRow,
  type BulkOutcome,
  type BulkReport,
  ConnectionError,
  computeBranchPreviewRow,
  createPlatformAdapter,
  describeBranchPrecheck,
  isBranchCreationTarget,
  type Namespace,
  type PlatformAdapter,
  repositoryPath,
  resolveBranchPattern,
  runBulk,
} from "@git-bulk-maestro/core"
import type { Command } from "commander"
import { loadConnectionOrExit } from "../connection"
import { resolveNamespace } from "../namespace"
import { filterByRepos, fulfilledRowsOfRepositories } from "../repositories"
import { printTable } from "../table"

// `PlatformAdapter` のうち `branch create` が使うメソッドをまとめた型。テストでは
// commander や実接続を介さず、この型を満たすフェイクを直接渡して検証する。
export type BranchCreateAdapter = Pick<
  PlatformAdapter,
  "listNamespaces" | "listRepositories" | "findBranch" | "createBranch"
>

type WriteAdapter = Pick<PlatformAdapter, "createBranch">

function isFulfilled<T>(
  outcome: BulkOutcome<T>,
): outcome is Extract<BulkOutcome<T>, { status: "fulfilled" }> {
  return outcome.status === "fulfilled"
}

function fulfilledRows(
  report: BulkReport<BranchPreviewRow>,
): BranchPreviewRow[] {
  return report.outcomes.filter(isFulfilled).map((outcome) => outcome.value)
}

function printPreview(report: BulkReport<BranchPreviewRow>): void {
  const header = ["リポジトリ", "作成されるブランチ", "事前チェック"]
  const rows = report.outcomes.map((outcome) =>
    outcome.status === "fulfilled"
      ? [
          repositoryPath(outcome.repository),
          outcome.value.newBranchResolution.status === "resolved"
            ? outcome.value.newBranchResolution.value
            : "-",
          describeBranchPrecheck(outcome.value.precheck),
        ]
      : [
          repositoryPath(outcome.repository),
          "-",
          `取得失敗: ${outcome.reason}`,
        ],
  )
  printTable([header, ...rows])

  const rowsOnly = fulfilledRows(report)
  const targetCount = rowsOnly.filter((row) =>
    isBranchCreationTarget(row.precheck),
  ).length

  console.log()
  console.log(
    `対象: ${targetCount} 件 / 除外: ${rowsOnly.length - targetCount} 件 / 取得失敗: ${report.failed} 件`,
  )
}

function printCreateResult(report: BulkReport<Branch>): void {
  const header = ["リポジトリ", "結果"]
  const rows = report.outcomes.map((outcome) =>
    outcome.status === "fulfilled"
      ? [
          repositoryPath(outcome.repository),
          `作成: ${outcome.value.name}${outcome.value.webUrl === undefined ? "" : ` (${outcome.value.webUrl})`}`,
        ]
      : [repositoryPath(outcome.repository), `失敗: ${outcome.reason}`],
  )
  printTable([header, ...rows])
  console.log()
  console.log(`成功: ${report.succeeded} 件 / 失敗: ${report.failed} 件`)
}

function toJson(
  namespace: Namespace,
  source: string,
  pattern: string,
  now: Date,
  previewReport: BulkReport<BranchPreviewRow>,
  createReport: BulkReport<Branch> | undefined,
) {
  return {
    namespace,
    source,
    pattern,
    now: now.toISOString(),
    preview: {
      succeeded: previewReport.succeeded,
      failed: previewReport.failed,
      rows: previewReport.outcomes.map((outcome) =>
        outcome.status === "fulfilled"
          ? {
              status: outcome.status,
              repository: outcome.repository,
              newBranchResolution: outcome.value.newBranchResolution,
              precheck: {
                ...outcome.value.precheck,
                description: describeBranchPrecheck(outcome.value.precheck),
              },
              isTarget: isBranchCreationTarget(outcome.value.precheck),
            }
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
                    branch: outcome.value,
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

// 対象行にブランチを作る。名前は事前チェックを通った(= 解決済みの)行だけを渡す前提。
function createBranchesForRows(
  adapter: WriteAdapter,
  source: string,
  rows: readonly BranchPreviewRow[],
  concurrency: number,
): Promise<BulkReport<Branch>> {
  const resolutions = new Map(
    rows.map((row) => [
      repositoryPath(row.repository),
      row.newBranchResolution,
    ]),
  )

  return runBulk(
    rows.map((row) => row.repository),
    async (repository) => {
      const resolution = resolutions.get(repositoryPath(repository))
      if (resolution === undefined || resolution.status !== "resolved") {
        throw new Error(
          `作成するブランチ名が決まっていません: ${repository.name}`,
        )
      }
      return adapter.createBranch(repository, resolution.value, source)
    },
    { concurrency },
  )
}

export interface BranchCreateParams {
  namespacePath: string | undefined
  reposOption: string | undefined
  source: string
  pattern: string
  json: boolean
  dryRun: boolean
  concurrency: number
}

/**
 * `gbm branch create` の本体。`--dry-run` のときは `adapter.createBranch` を一切呼ばずに返る。
 */
export async function runBranchCreate(
  adapter: BranchCreateAdapter,
  params: BranchCreateParams,
): Promise<void> {
  const namespace = await resolveNamespace(
    adapter.listNamespaces,
    params.namespacePath,
  )

  if (!params.json) console.log("取得中...")
  const repositoriesReport = await adapter.listRepositories(namespace)
  const targetRepositories = filterByRepos(
    fulfilledRowsOfRepositories(repositoriesReport),
    params.reposOption,
  )

  // 一覧にプレビューを出す時点の日時をここで1回だけ作り、実行まで同じ値を使う
  // (タグ作成と同じ。--dry-run と本実行で `{date}` などの値が揺れないため)。
  const now = new Date()
  const empty: BulkReport<BranchPreviewRow> = {
    outcomes: [],
    succeeded: 0,
    failed: 0,
  }

  if (targetRepositories.length === 0) {
    if (params.json) {
      console.log(
        JSON.stringify(
          toJson(
            namespace,
            params.source,
            params.pattern,
            now,
            empty,
            undefined,
          ),
        ),
      )
    } else {
      console.log("対象リポジトリがありません。")
    }
    return
  }

  const previewReport = await runBulk(
    targetRepositories,
    (repository) =>
      computeBranchPreviewRow(
        adapter,
        repository,
        params.source,
        resolveBranchPattern(params.pattern, repository, now),
      ),
    { concurrency: params.concurrency },
  )

  if (params.dryRun) {
    if (params.json) {
      console.log(
        JSON.stringify(
          toJson(
            namespace,
            params.source,
            params.pattern,
            now,
            previewReport,
            undefined,
          ),
        ),
      )
    } else {
      printPreview(previewReport)
    }
    return
  }

  const createReport = await createBranchesForRows(
    adapter,
    params.source,
    fulfilledRows(previewReport).filter((row) =>
      isBranchCreationTarget(row.precheck),
    ),
    params.concurrency,
  )

  if (params.json) {
    console.log(
      JSON.stringify(
        toJson(
          namespace,
          params.source,
          params.pattern,
          now,
          previewReport,
          createReport,
        ),
      ),
    )
  } else {
    printPreview(previewReport)
    console.log()
    printCreateResult(createReport)
  }
}

interface BranchCreateOptions {
  from: string
  pattern: string
  json: boolean
}

export default function registerBranchCommands(program: Command): void {
  const branch = program.command("branch").description("ブランチに関する操作")

  branch
    .command("create")
    .description(
      "パターンから解決した名前で、元ブランチの最新コミットからブランチを作成する",
    )
    .requiredOption("--from <branch>", "作成元のブランチ")
    .requiredOption(
      "--pattern <pattern>",
      "ブランチ名のパターン(例: 'release/{date}')",
    )
    .option("--json", "人間向けの表示ではなく JSON で出力する", false)
    .action(async (options: BranchCreateOptions) => {
      const globalOptions = program.opts()
      const connection = loadConnectionOrExit()
      const adapter = createPlatformAdapter(connection)

      try {
        await runBranchCreate(adapter, {
          namespacePath:
            typeof globalOptions.namespace === "string"
              ? globalOptions.namespace
              : undefined,
          reposOption:
            typeof globalOptions.repos === "string"
              ? globalOptions.repos
              : undefined,
          source: options.from,
          pattern: options.pattern,
          json: options.json,
          dryRun: globalOptions.dryRun === true,
          concurrency:
            typeof globalOptions.concurrency === "number"
              ? globalOptions.concurrency
              : 8,
        })
      } catch (error) {
        // 接続自体の失敗(認証切れ・到達不可)は、スタックトレースではなく理由だけを見せて終了する。
        if (error instanceof ConnectionError) {
          console.error(error.message)
          process.exit(1)
        }
        throw error
      }
    })
}
