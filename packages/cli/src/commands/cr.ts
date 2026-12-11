import {
  type ChangeRequest,
  type ChangeRequestPreviewRow,
  computeChangeRequestPreviewRow,
  createPlatformAdapter,
  describeChangeRequestPrecheck,
  isChangeRequestTarget,
  type PlatformAdapter,
  performCreateChangeRequest,
  repositoryPath,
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

// `PlatformAdapter` のうち `cr create` が使うメソッドをまとめた型。テストでは commander や
// 実接続を介さず、この型を満たすフェイクを直接渡して検証する。
export type ChangeRequestCreateAdapter = Pick<
  PlatformAdapter,
  | "listNamespaces"
  | "listRepositories"
  | "findBranch"
  | "hasCommitsAhead"
  | "findOpenChangeRequest"
  | "createChangeRequest"
>

export interface ChangeRequestCreateParams extends BulkWriteParams {
  source: string
  /** 空なら各リポジトリのデフォルトブランチ。 */
  target: string
  /** タイトルのパターン。 */
  title: string
  description: string
  draft: boolean
}

function precheckText(row: ChangeRequestPreviewRow): string {
  const text = describeChangeRequestPrecheck(row.precheck)
  return row.precheck.status === "existing-change-request" &&
    row.precheck.existing.webUrl !== undefined
    ? `${text} (${row.precheck.existing.webUrl})`
    : text
}

function changeRequestCreateDefinition(
  adapter: ChangeRequestCreateAdapter,
  params: ChangeRequestCreateParams,
): BulkWriteDefinition<ChangeRequestPreviewRow, ChangeRequest> {
  return {
    kind: "create-change-request",
    previewRow: (repository, now, defaultBranch) =>
      computeChangeRequestPreviewRow(adapter, repository, defaultBranch, {
        source: params.source,
        target: params.target,
        titlePattern: params.title,
        now,
      }),
    isTarget: (row) => isChangeRequestTarget(row.precheck),
    // タイトルは事前チェックを通った(= 解決済みの)行だけに渡ってくる前提。
    execute: async (row) => {
      if (row.titleResolution.status !== "resolved") {
        throw new Error(
          `作成するタイトルが決まっていません: ${row.repository.name}`,
        )
      }
      return performCreateChangeRequest(adapter, row.repository, {
        source: row.source,
        target: row.target,
        title: row.titleResolution.value,
        description: params.description,
        draft: params.draft,
      })
    },

    previewHeader: [
      "リポジトリ",
      "ソース → ターゲット",
      "タイトル",
      "事前チェック",
    ],
    previewCells: (row) => [
      repositoryPath(row.repository),
      `${row.source} → ${row.target}`,
      row.titleResolution.status === "resolved"
        ? row.titleResolution.value
        : "-",
      precheckText(row),
    ],
    resultCell: (changeRequest) =>
      `作成: #${changeRequest.number}${changeRequest.webUrl === undefined ? "" : ` (${changeRequest.webUrl})`}`,

    jsonHeader: (now) => ({
      source: params.source,
      target: params.target === "" ? null : params.target,
      title: params.title,
      description: params.description,
      draft: params.draft,
      now: now.toISOString(),
    }),
    jsonPreviewRow: (row) => ({
      source: row.source,
      target: row.target,
      titleResolution: row.titleResolution,
      precheck: {
        ...row.precheck,
        description: describeChangeRequestPrecheck(row.precheck),
      },
      isTarget: isChangeRequestTarget(row.precheck),
    }),
    jsonArtifactKey: "changeRequest",
  }
}

/**
 * `gbm cr create` の本体。`--dry-run` のときは `adapter.createChangeRequest` を一切呼ばずに返る。
 */
export function runChangeRequestCreate(
  adapter: ChangeRequestCreateAdapter,
  params: ChangeRequestCreateParams,
): Promise<ExitCode> {
  return runBulkWrite(
    adapter,
    params,
    changeRequestCreateDefinition(adapter, params),
  )
}

interface ChangeRequestCreateOptions {
  source: string
  target: string | undefined
  title: string
  description: string
  draft: boolean
  json: boolean
}

export default function registerChangeRequestCommands(program: Command): void {
  const changeRequest = program
    .command("cr")
    .description("変更リクエスト(プルリクエスト・マージリクエスト)に関する操作")

  changeRequest
    .command("create")
    .description(
      "ソースブランチからターゲットブランチへの変更リクエストを作成する",
    )
    .requiredOption("--source <branch>", "ソースブランチ")
    .option(
      "--target <branch>",
      "ターゲットブランチ(省略時は各リポジトリのデフォルトブランチ)",
    )
    .requiredOption(
      "--title <pattern>",
      "タイトルのパターン(例: 'Release {date}')。{source} {target} {repo} {namespace} {date} {datetime} が使える",
    )
    .option(
      "--description <text>",
      "説明(プレースホルダは解決せず、そのまま送る)",
      "",
    )
    .option("--draft", "下書きとして作成する", false)
    .option("--json", "人間向けの表示ではなく JSON で出力する", false)
    .addHelpText(
      "after",
      "\n例:\n  gbm cr create --source release/2026-07-02 --target main --title 'Release {date}' --dry-run",
    )
    .action(
      commandAction(async (options: ChangeRequestCreateOptions) =>
        runChangeRequestCreate(createPlatformAdapter(loadConnection()), {
          ...bulkGlobalOptionsOf(program),
          source: options.source,
          target: options.target ?? "",
          title: options.title,
          description: options.description,
          draft: options.draft,
          json: options.json,
          yes: false,
        }),
      ),
    )
}
