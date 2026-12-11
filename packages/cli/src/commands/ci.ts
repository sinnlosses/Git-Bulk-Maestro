import {
  type BulkOutcome,
  type CiInput,
  type CiPreviewRow,
  type CiRun,
  type CiRunStart,
  type CiStatusRow,
  type CiWorkflowRequirement,
  ciWorkflowRequirement,
  computeCiPreviewRow,
  computeCiStatusRow,
  createPlatformAdapter,
  describeCiPrecheck,
  describeCiRunStatus,
  isCiTarget,
  type PlatformAdapter,
  type PlatformKind,
  performRunCi,
  repositoryPath,
  runBulk,
} from "@git-bulk-maestro/core"
import type { Command } from "commander"
import {
  type BulkWriteDefinition,
  type BulkWriteParams,
  bulkGlobalOptionsOf,
  runBulkWrite,
} from "../bulkWrite"
import { loadConnection } from "../connection"
import {
  commandAction,
  type ExitCode,
  exitCodeForFailures,
  UsageError,
} from "../exitCode"
import { selectTargetRepositories } from "../repositories"
import { printTable } from "../table"

// `PlatformAdapter` のうち `ci run` が使うメソッドをまとめた型。
export type CiRunAdapter = Pick<
  PlatformAdapter,
  | "listNamespaces"
  | "listRepositories"
  | "findBranch"
  | "findWorkflow"
  | "findLatestCiRun"
  | "startCiRun"
>

// `PlatformAdapter` のうち `ci status` が使うメソッドをまとめた型。
export type CiStatusAdapter = Pick<
  PlatformAdapter,
  "listNamespaces" | "listRepositories" | "findLatestCiRun"
>

export interface CiRunParams extends BulkWriteParams {
  /** 空なら各リポジトリのデフォルトブランチ。 */
  ref: string | undefined
  workflow: string | undefined
  /** `KEY=VALUE` の形のまま受けた `--input`。検証は実行の中で行う。 */
  inputs: readonly string[]
}

export interface CiStatusParams {
  namespacePath: string | undefined
  reposOption: string | undefined
  concurrency: number
  ref: string | undefined
  json: boolean
}

/**
 * `--input KEY=VALUE` を `CiInput` に直す。`=` が無い値とキーが空の値は入力の誤り。
 * 値に `=` が含まれていてよい(最初の `=` で分ける)。同じキーが重なったら、後のものを採る。
 */
export function parseCiInputs(raw: readonly string[]): CiInput[] {
  const byKey = new Map<string, string>()
  for (const entry of raw) {
    const separator = entry.indexOf("=")
    const key = separator < 0 ? "" : entry.slice(0, separator).trim()
    if (separator < 0 || key === "") {
      throw new UsageError(
        `--input は KEY=VALUE の形で指定してください: ${entry}`,
      )
    }
    byKey.set(key, entry.slice(separator + 1))
  }
  return [...byKey].map(([key, value]) => ({ key, value }))
}

function linkSuffix(url: string | undefined): string {
  return url === undefined ? "" : ` (${url})`
}

function latestText(latest: CiRun | undefined): string {
  return `${describeCiRunStatus(latest?.status)}${linkSuffix(latest?.webUrl)}`
}

function ciRunDefinition(
  adapter: CiRunAdapter,
  params: CiRunParams,
  workflow: string | undefined,
  requirement: CiWorkflowRequirement,
  inputs: readonly CiInput[],
): BulkWriteDefinition<CiPreviewRow, CiRunStart> {
  return {
    kind: "run-ci",
    previewRow: (repository, _now, defaultBranch) =>
      computeCiPreviewRow(adapter, repository, {
        branch: params.ref ?? defaultBranch,
        workflow,
        workflowRequirement: requirement,
      }),
    isTarget: (row) => isCiTarget(row.precheck),
    execute: (row) =>
      performRunCi(adapter, row.repository, {
        ref: row.branch,
        workflow,
        inputs,
      }),

    previewHeader: ["リポジトリ", "ブランチ", "直近の CI", "事前チェック"],
    previewCells: (row) => [
      repositoryPath(row.repository),
      row.branch,
      latestText(row.latest),
      describeCiPrecheck(row.precheck),
    ],
    resultCell: (start) => `開始: ${start.ref}${linkSuffix(start.webUrl)}`,

    jsonHeader: () => ({
      ref: params.ref ?? null,
      workflow: workflow ?? null,
      inputs,
    }),
    jsonPreviewRow: (row) => ({
      branch: row.branch,
      latest:
        row.latest === undefined
          ? null
          : {
              ...row.latest,
              description: describeCiRunStatus(row.latest.status),
            },
      precheck: {
        ...row.precheck,
        description: describeCiPrecheck(row.precheck),
      },
      isTarget: isCiTarget(row.precheck),
    }),
    jsonArtifactKey: "ciRun",
  }
}

/**
 * `gbm ci run` の本体。ワークフローの入力が要るプラットフォーム(`ciWorkflowRequirement()`)で
 * `--workflow` が無いときは入力の誤り。`--dry-run` のときは `adapter.startCiRun` を一切呼ばずに返る。
 */
export function runCiRun(
  adapter: CiRunAdapter,
  kind: PlatformKind,
  params: CiRunParams,
): Promise<ExitCode> {
  const requirement = ciWorkflowRequirement(kind)
  if (requirement === "required" && params.workflow === undefined) {
    return Promise.reject(
      new UsageError("--workflow を指定してください(例: --workflow ci.yml)"),
    )
  }
  const inputs = parseCiInputs(params.inputs)
  const workflow = requirement === "required" ? params.workflow : undefined
  return runBulkWrite(
    adapter,
    params,
    ciRunDefinition(adapter, params, workflow, requirement, inputs),
  )
}

function statusRowOf(outcome: BulkOutcome<CiStatusRow>): string[] {
  if (outcome.status === "fulfilled") {
    return [
      repositoryPath(outcome.repository),
      outcome.value.branch,
      describeCiRunStatus(outcome.value.latest?.status),
      outcome.value.latest?.webUrl ?? "-",
    ]
  }
  return [
    repositoryPath(outcome.repository),
    "-",
    `取得失敗: ${outcome.reason}`,
    "-",
  ]
}

/** `gbm ci status` の本体。1件でも取得に失敗したら終了コード 2(読み取り操作の取得の失敗)。 */
export async function runCiStatus(
  adapter: CiStatusAdapter,
  params: CiStatusParams,
): Promise<ExitCode> {
  const selection = await selectTargetRepositories(adapter, params)
  const report = await runBulk(
    selection.repositories,
    async (repository) => {
      const branch =
        params.ref ?? selection.defaultBranches.get(repositoryPath(repository))
      if (branch === undefined) {
        throw new Error(
          `デフォルトブランチを取得できません: ${repositoryPath(repository)}`,
        )
      }
      return computeCiStatusRow(adapter, repository, branch)
    },
    { concurrency: params.concurrency },
  )

  if (params.json) {
    console.log(
      JSON.stringify({
        namespace: selection.namespace,
        ref: params.ref ?? null,
        succeeded: report.succeeded,
        failed: report.failed,
        repositories: report.outcomes.map((outcome) =>
          outcome.status === "fulfilled"
            ? {
                status: outcome.status,
                repository: outcome.repository,
                branch: outcome.value.branch,
                latest:
                  outcome.value.latest === undefined
                    ? null
                    : {
                        ...outcome.value.latest,
                        description: describeCiRunStatus(
                          outcome.value.latest.status,
                        ),
                      },
              }
            : {
                status: outcome.status,
                repository: outcome.repository,
                reason: outcome.reason,
              },
        ),
      }),
    )
  } else if (selection.repositories.length === 0) {
    console.log("対象リポジトリがありません。")
  } else {
    printTable([
      ["リポジトリ", "ブランチ", "状態", "リンク"],
      ...report.outcomes.map(statusRowOf),
    ])
    console.log()
    console.log(`成功: ${report.succeeded} 件 / 失敗: ${report.failed} 件`)
  }
  return exitCodeForFailures(selection.listingFailed + report.failed)
}

function collectInput(value: string, previous: string[]): string[] {
  return [...previous, value]
}

interface CiRunOptions {
  ref: string | undefined
  workflow: string | undefined
  input: string[]
  json: boolean
}

export default function registerCiCommands(program: Command): void {
  const ci = program.command("ci").description("CI に関する操作")

  ci.command("run")
    .description(
      "指定したブランチで CI を一括で開始する(--dry-run でプレビューだけ確認できる)",
    )
    .option(
      "--ref <name>",
      "CI を開始するブランチ(省略時は各リポジトリのデフォルトブランチ)",
    )
    .option(
      "--workflow <file>",
      "ワークフローのファイル名(例: ci.yml。ワークフローの入力が要るプラットフォームでは必須)",
    )
    .option(
      "--input <KEY=VALUE>",
      "CI に渡すキーと値(繰り返して指定できる)",
      collectInput,
      [],
    )
    .option("--json", "人間向けの表示ではなく JSON で出力する", false)
    .action(
      commandAction(async (options: CiRunOptions) => {
        const connection = loadConnection()
        return runCiRun(
          createPlatformAdapter(connection),
          connection.endpoint.kind,
          {
            ...bulkGlobalOptionsOf(program),
            ref: options.ref,
            workflow: options.workflow,
            inputs: options.input,
            yes: false,
            json: options.json,
          },
        )
      }),
    )

  ci.command("status")
    .description("リポジトリごとの直近の CI の状態を表示する")
    .option(
      "--ref <name>",
      "状態を見るブランチ(省略時は各リポジトリのデフォルトブランチ)",
    )
    .option("--json", "人間向けの表示ではなく JSON で出力する", false)
    .action(
      commandAction(
        async (options: { ref: string | undefined; json: boolean }) => {
          const global = bulkGlobalOptionsOf(program)
          return runCiStatus(createPlatformAdapter(loadConnection()), {
            namespacePath: global.namespacePath,
            reposOption: global.reposOption,
            concurrency: global.concurrency,
            ref: options.ref,
            json: options.json,
          })
        },
      ),
    )
}
