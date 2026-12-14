import {
  computeDefaultBranchPreviewRow,
  createPlatformAdapter,
  type DefaultBranchChange,
  type DefaultBranchPreviewRow,
  describeDefaultBranchPrecheck,
  isDefaultBranchTarget,
  type PlatformAdapter,
  performChangeDefaultBranch,
  repositoryPath,
} from "@git-conductor/core"
import type { Command } from "commander"
import {
  type BulkWriteDefinition,
  type BulkWriteParams,
  bulkGlobalOptionsOf,
  runBulkWrite,
} from "../bulkWrite"
import { loadConnection } from "../connection"
import { commandAction, type ExitCode } from "../exitCode"

// `PlatformAdapter` のうち `default-branch set` が使うメソッドをまとめた型。
export type DefaultBranchSetAdapter = Pick<
  PlatformAdapter,
  "listNamespaces" | "listRepositories" | "findBranch" | "setDefaultBranch"
>

export interface DefaultBranchSetParams extends BulkWriteParams {
  /** 新しいデフォルトブランチ。 */
  branch: string
}

function defaultBranchSetDefinition(
  adapter: DefaultBranchSetAdapter,
  params: DefaultBranchSetParams,
): BulkWriteDefinition<DefaultBranchPreviewRow, DefaultBranchChange> {
  return {
    kind: "change-default-branch",
    previewRow: (repository, _now, defaultBranch) =>
      computeDefaultBranchPreviewRow(
        adapter,
        repository,
        defaultBranch,
        params.branch,
      ),
    isTarget: (row) => isDefaultBranchTarget(row.precheck),
    execute: (row) =>
      performChangeDefaultBranch(adapter, row.repository, {
        branch: row.branch,
        current: row.current,
      }),

    previewHeader: ["リポジトリ", "変更(現在 → 変更後)", "事前チェック"],
    previewCells: (row) => [
      repositoryPath(row.repository),
      `${row.current} → ${row.branch}`,
      describeDefaultBranchPrecheck(row.precheck),
    ],
    resultCell: (change) => `変更: ${change.previous} → ${change.current}`,

    jsonHeader: () => ({ branch: params.branch }),
    jsonPreviewRow: (row) => ({
      current: row.current,
      branch: row.branch,
      precheck: {
        ...row.precheck,
        description: describeDefaultBranchPrecheck(row.precheck),
      },
      isTarget: isDefaultBranchTarget(row.precheck),
    }),
    jsonArtifactKey: "change",
  }
}

/**
 * `gcon default-branch set` の本体。`--yes` が無ければ実行せず、`--dry-run` のときは
 * `adapter.setDefaultBranch` を一切呼ばずに返る。
 */
export function runDefaultBranchSet(
  adapter: DefaultBranchSetAdapter,
  params: DefaultBranchSetParams,
): Promise<ExitCode> {
  return runBulkWrite(
    adapter,
    params,
    defaultBranchSetDefinition(adapter, params),
  )
}

interface DefaultBranchSetOptions {
  branch: string
  yes: boolean
  json: boolean
}

export default function registerDefaultBranchCommands(program: Command): void {
  const defaultBranch = program
    .command("default-branch")
    .description("デフォルトブランチに関する操作(危険操作)")

  defaultBranch
    .command("set")
    .description(
      "デフォルトブランチを変更する。実行には --yes が要る(--dry-run でプレビューだけ確認できる)",
    )
    .requiredOption("--branch <name>", "新しいデフォルトブランチ")
    .option("--yes", "確認せずに実行する", false)
    .option("--json", "人間向けの表示ではなく JSON で出力する", false)
    .addHelpText(
      "after",
      "\n例:\n  gcon default-branch set --branch develop --dry-run\n  gcon default-branch set --branch develop --yes",
    )
    .action(
      commandAction(async (options: DefaultBranchSetOptions) =>
        runDefaultBranchSet(createPlatformAdapter(loadConnection()), {
          ...bulkGlobalOptionsOf(program),
          branch: options.branch,
          yes: options.yes,
          json: options.json,
        }),
      ),
    )
}
