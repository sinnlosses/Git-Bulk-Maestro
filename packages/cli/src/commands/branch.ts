import {
  type Branch,
  type BranchPreviewRow,
  computeBranchPreviewRow,
  createPlatformAdapter,
  describeBranchPrecheck,
  isBranchCreationTarget,
  type PlatformAdapter,
  performCreateBranch,
  repositoryPath,
  resolveBranchPattern,
} from "@git-bulk-maestro/core"
import type { Command } from "commander"
import {
  type BulkWriteDefinition,
  type BulkWriteParams,
  bulkGlobalOptionsOf,
  runBulkWrite,
} from "../bulkWrite"
import { loadConnection } from "../connection"
import { commandAction, type ExitCode } from "../exitCode"

// `PlatformAdapter` のうち `branch create` が使うメソッドをまとめた型。テストでは
// commander や実接続を介さず、この型を満たすフェイクを直接渡して検証する。
export type BranchCreateAdapter = Pick<
  PlatformAdapter,
  "listNamespaces" | "listRepositories" | "findBranch" | "createBranch"
>

export interface BranchCreateParams extends BulkWriteParams {
  source: string
  pattern: string
}

function branchCreateDefinition(
  adapter: BranchCreateAdapter,
  params: BranchCreateParams,
): BulkWriteDefinition<BranchPreviewRow, Branch> {
  return {
    kind: "create-branch",
    previewRow: (repository, now) =>
      computeBranchPreviewRow(
        adapter,
        repository,
        params.source,
        resolveBranchPattern(params.pattern, repository, now),
      ),
    isTarget: (row) => isBranchCreationTarget(row.precheck),
    // 名前は事前チェックを通った(= 解決済みの)行だけに渡ってくる前提。
    execute: async (row) => {
      if (row.newBranchResolution.status !== "resolved") {
        throw new Error(
          `作成するブランチ名が決まっていません: ${row.repository.name}`,
        )
      }
      return performCreateBranch(adapter, row.repository, {
        source: params.source,
        name: row.newBranchResolution.value,
      })
    },

    previewHeader: ["リポジトリ", "作成されるブランチ", "事前チェック"],
    previewCells: (row) => [
      repositoryPath(row.repository),
      row.newBranchResolution.status === "resolved"
        ? row.newBranchResolution.value
        : "-",
      describeBranchPrecheck(row.precheck),
    ],
    resultCell: (branch) =>
      `作成: ${branch.name}${branch.webUrl === undefined ? "" : ` (${branch.webUrl})`}`,

    jsonHeader: (now) => ({
      source: params.source,
      pattern: params.pattern,
      now: now.toISOString(),
    }),
    jsonPreviewRow: (row) => ({
      newBranchResolution: row.newBranchResolution,
      precheck: {
        ...row.precheck,
        description: describeBranchPrecheck(row.precheck),
      },
      isTarget: isBranchCreationTarget(row.precheck),
    }),
    jsonArtifactKey: "branch",
  }
}

/**
 * `gbm branch create` の本体。`--dry-run` のときは `adapter.createBranch` を一切呼ばずに返る。
 */
export function runBranchCreate(
  adapter: BranchCreateAdapter,
  params: BranchCreateParams,
): Promise<ExitCode> {
  return runBulkWrite(adapter, params, branchCreateDefinition(adapter, params))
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
    .addHelpText(
      "after",
      "\n例:\n  gbm branch create --from main --pattern 'release/{date}' --dry-run",
    )
    .action(
      commandAction(async (options: BranchCreateOptions) =>
        runBranchCreate(createPlatformAdapter(loadConnection()), {
          ...bulkGlobalOptionsOf(program),
          source: options.from,
          pattern: options.pattern,
          json: options.json,
          yes: false,
        }),
      ),
    )
}
