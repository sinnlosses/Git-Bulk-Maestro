import {
  computeTagPreviewRow,
  createPlatformAdapter,
  describeTagPrecheck,
  isTagCreationTarget,
  type PlatformAdapter,
  performCreateTag,
  repositoryPath,
  resolvePattern,
  type Tag,
  type TagPreviewRow,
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

// `PlatformAdapter` のうち `tag create` が使うメソッドをまとめた型。テストでは
// commander や実接続を介さず、この型を満たすフェイクを直接渡して検証する。
export type TagCreateAdapter = Pick<
  PlatformAdapter,
  | "listNamespaces"
  | "listRepositories"
  | "listTags"
  | "hasCommitsSince"
  | "createTag"
>

export interface TagCreateParams extends BulkWriteParams {
  ref: string
  pattern: string
  includeUnchanged: boolean
}

function repositoryCell(row: TagPreviewRow): string {
  const path = repositoryPath(row.repository)
  return row.hasTargetBranch ? path : `${path} [警告: 対象ブランチなし]`
}

function tagCreateDefinition(
  adapter: TagCreateAdapter,
  params: TagCreateParams,
): BulkWriteDefinition<TagPreviewRow, Tag> {
  return {
    kind: "create-tag",
    previewRow: (repository, now) =>
      computeTagPreviewRow(
        adapter,
        repository,
        params.ref,
        (target, existingTags) =>
          resolvePattern(params.pattern, target, existingTags, now),
      ),
    isTarget: (row) =>
      isTagCreationTarget(row.precheck, params.includeUnchanged),
    // 名前は事前チェックを通った(= 解決済みの)行だけに渡ってくる前提。
    execute: async (row) => {
      if (row.newTagResolution.status !== "resolved") {
        throw new Error(
          `作成するタグ名が決まっていません: ${row.repository.name}`,
        )
      }
      return performCreateTag(adapter, row.repository, {
        ref: params.ref,
        name: row.newTagResolution.value,
      })
    },

    previewHeader: ["リポジトリ", "最新タグ", "新しいタグ", "状態"],
    previewCells: (row) => [
      repositoryCell(row),
      row.latestTag?.name ?? "-",
      row.newTagResolution.status === "resolved"
        ? row.newTagResolution.value
        : "-",
      describeTagPrecheck(row.precheck),
    ],
    resultCell: (tag) => `作成: ${tag.name}`,

    jsonHeader: (now) => ({
      ref: params.ref,
      pattern: params.pattern,
      now: now.toISOString(),
      includeUnchanged: params.includeUnchanged,
    }),
    jsonPreviewRow: (row) => ({
      latestTag: row.latestTag ?? null,
      newTagResolution: row.newTagResolution,
      hasTargetBranch: row.hasTargetBranch,
      precheck: {
        ...row.precheck,
        description: describeTagPrecheck(row.precheck),
      },
      isTarget: isTagCreationTarget(row.precheck, false),
      isTargetIncludingUnchanged: isTagCreationTarget(row.precheck, true),
    }),
    jsonArtifactKey: "tag",
  }
}

/**
 * `gbm tag create` の本体。commander のオプション解決とプラットフォーム接続の組み立ては
 * 呼び出し側(`registerTagCommands`)が済ませ、ここでは `PlatformAdapter` 越しにしか
 * プラットフォームへ触らない。`--dry-run` のときは `adapter.createTag` を一切呼ばずに返る。
 */
export function runTagCreate(
  adapter: TagCreateAdapter,
  params: TagCreateParams,
): Promise<ExitCode> {
  return runBulkWrite(adapter, params, tagCreateDefinition(adapter, params))
}

interface TagCreateOptions {
  ref: string
  pattern: string
  json: boolean
  includeUnchanged: boolean
}

export default function registerTagCommands(program: Command): void {
  const tag = program.command("tag").description("タグに関する操作")

  tag
    .command("create")
    .description(
      "パターンから解決した名前で、対象ブランチの最新コミットに軽量タグを作成する",
    )
    .requiredOption("--ref <branch>", "タグを打つ対象ブランチ")
    .requiredOption(
      "--pattern <pattern>",
      "タグ名のパターン(例: 'v{next-patch}')",
    )
    .option("--json", "人間向けの表示ではなく JSON で出力する", false)
    .option(
      "--include-unchanged",
      "最新タグ以降にコミットが無いリポジトリも対象に含める",
      false,
    )
    .addHelpText(
      "after",
      "\n例:\n  gbm tag create --ref release/2026-07-02 --pattern 'v{next-patch}' --dry-run",
    )
    .action(
      commandAction(async (options: TagCreateOptions) =>
        runTagCreate(createPlatformAdapter(loadConnection()), {
          ...bulkGlobalOptionsOf(program),
          ref: options.ref,
          pattern: options.pattern,
          json: options.json,
          yes: false,
          includeUnchanged: options.includeUnchanged,
        }),
      ),
    )
}
