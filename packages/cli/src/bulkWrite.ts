import {
  type BulkOutcome,
  type BulkReport,
  DEFAULT_CONCURRENCY,
  type Namespace,
  type PlatformAdapter,
  type RepositoryRef,
  repositoryPath,
  runBulk,
  WRITE_OPERATION_CONFIRMATIONS,
  type WriteOperationKind,
} from "@git-bulk-maestro/core"
import type { Command } from "commander"
import { type ExitCode, exitCodeForFailures } from "./exitCode"
import { parseConcurrency } from "./optionValues"
import { selectTargetRepositories } from "./repositories"
import { printTable } from "./table"

/** 一括操作のコマンドに共通のグローバルオプション(`packages/cli/src/index.ts`)。 */
export interface BulkGlobalOptions {
  namespacePath: string | undefined
  reposOption: string | undefined
  dryRun: boolean
  concurrency: number
}

/** commander が解釈したグローバルオプションを、型のついた値に直す。 */
export function bulkGlobalOptionsOf(program: Command): BulkGlobalOptions {
  const options = program.opts()
  return {
    namespacePath:
      typeof options.namespace === "string" ? options.namespace : undefined,
    reposOption: typeof options.repos === "string" ? options.repos : undefined,
    dryRun: options.dryRun === true,
    concurrency:
      (typeof options.concurrency === "string"
        ? parseConcurrency(options.concurrency)
        : undefined) ?? DEFAULT_CONCURRENCY,
  }
}

export interface BulkWriteParams extends BulkGlobalOptions {
  json: boolean
  /** 確認が要る操作(危険操作)の実行を許可する。確認の要らない操作では見ない。 */
  yes: boolean
}

/**
 * 書き込み操作1つの定義。コマンドのファイルは、プレビューの1行の計算と実行を `core` の関数で
 * 組み、表の列と `--json` の形を決めてここへ渡す。
 *
 * `Row` はプレビューの1行、`Artifact` は1件の実行が作ったもの。
 */
export interface BulkWriteDefinition<Row, Artifact> {
  /** 操作の種別。実行の前に確認が要るかを `core` の定義から引く。 */
  kind: WriteOperationKind
  /**
   * 1リポジトリぶんのプレビュー行を作る。`now` は一覧を取得した後に1回だけ作った日時で、
   * プレビュー・実行・`--json` のすべてで同じ値を使う(`{date}` などが揺れないため)。
   * `defaultBranch` は、一覧が返したそのリポジトリのデフォルトブランチ。
   */
  previewRow: (
    repository: RepositoryRef,
    now: Date,
    defaultBranch: string,
  ) => Promise<Row>
  /** 事前チェックの結果から、実行の対象にするか。 */
  isTarget: (row: Row) => boolean
  /** 対象の行を1件実行する。 */
  execute: (row: Row) => Promise<Artifact>

  /** プレビューの表の見出し。1列目はリポジトリ、最後の列は事前チェックの結果にする。 */
  previewHeader: readonly string[]
  /** プレビューの表の1行。`previewHeader` と同じ列数にする。 */
  previewCells: (row: Row) => string[]
  /** 結果の表の「結果」列(例: `作成: v1.0.1`)。 */
  resultCell: (artifact: Artifact) => string

  /**
   * `--json` の最上位で、`namespace` の後・`preview` の前に置く欄(入力と `now`)。
   * キーの順は出力の順になる。
   */
  jsonHeader: (now: Date) => Record<string, unknown>
  /** `--json` のプレビューの1行で、`status` と `repository` の後に置く欄。 */
  jsonPreviewRow: (row: Row) => Record<string, unknown>
  /** `--json` の結果の1行で、作ったものを置くキー(例: `tag`)。 */
  jsonArtifactKey: string
}

function fulfilledValues<T>(report: BulkReport<T>): T[] {
  const values: T[] = []
  for (const outcome of report.outcomes) {
    if (outcome.status === "fulfilled") values.push(outcome.value)
  }
  return values
}

function printPreview<Row, Artifact>(
  definition: BulkWriteDefinition<Row, Artifact>,
  report: BulkReport<Row>,
): void {
  const fillerCount = Math.max(0, definition.previewHeader.length - 2)
  const rows = report.outcomes.map((outcome) =>
    outcome.status === "fulfilled"
      ? definition.previewCells(outcome.value)
      : [
          repositoryPath(outcome.repository),
          ...Array.from({ length: fillerCount }, () => "-"),
          `取得失敗: ${outcome.reason}`,
        ],
  )
  printTable([definition.previewHeader, ...rows])

  const previewRows = fulfilledValues(report)
  const targetCount = previewRows.filter(definition.isTarget).length

  console.log()
  console.log(
    `対象: ${targetCount} 件 / 除外: ${previewRows.length - targetCount} 件 / 取得失敗: ${report.failed} 件`,
  )
}

function printResult<Row, Artifact>(
  definition: BulkWriteDefinition<Row, Artifact>,
  report: BulkReport<Artifact>,
): void {
  const rows = report.outcomes.map((outcome) => [
    repositoryPath(outcome.repository),
    outcome.status === "fulfilled"
      ? definition.resultCell(outcome.value)
      : `失敗: ${outcome.reason}`,
  ])
  printTable([["リポジトリ", "結果"], ...rows])
  console.log()
  console.log(`成功: ${report.succeeded} 件 / 失敗: ${report.failed} 件`)
}

function rejectedToJson<T>(
  outcome: Extract<BulkOutcome<T>, { status: "rejected" }>,
) {
  return {
    status: outcome.status,
    repository: outcome.repository,
    reason: outcome.reason,
  }
}

function toJson<Row, Artifact>(
  definition: BulkWriteDefinition<Row, Artifact>,
  namespace: Namespace,
  now: Date,
  previewReport: BulkReport<Row>,
  resultReport: BulkReport<Artifact> | undefined,
) {
  return {
    namespace,
    ...definition.jsonHeader(now),
    preview: {
      succeeded: previewReport.succeeded,
      failed: previewReport.failed,
      rows: previewReport.outcomes.map((outcome) =>
        outcome.status === "fulfilled"
          ? {
              status: outcome.status,
              repository: outcome.repository,
              ...definition.jsonPreviewRow(outcome.value),
            }
          : rejectedToJson(outcome),
      ),
    },
    result:
      resultReport === undefined
        ? null
        : {
            succeeded: resultReport.succeeded,
            failed: resultReport.failed,
            outcomes: resultReport.outcomes.map((outcome) =>
              outcome.status === "fulfilled"
                ? {
                    status: outcome.status,
                    repository: outcome.repository,
                    [definition.jsonArtifactKey]: outcome.value,
                  }
                : rejectedToJson(outcome),
            ),
          },
  }
}

/**
 * 書き込み操作のコマンドの本体。対象の決定 → プレビュー → `--dry-run` なら出力して終わり →
 * 対象の行だけ実行 → 出力、の順に進め、終了コードを返す。
 *
 * 終了コードは、一覧・プレビュー・実行のどこかでリポジトリ単位の失敗が1件でもあれば 2
 * (`--dry-run` を含む)。`--dry-run` のときは `definition.execute` を一切呼ばない。
 * 確認が要る操作(`WRITE_OPERATION_CONFIRMATIONS`)は、`--yes` が無ければプレビューだけを出して
 * 実行せず、終了コード 1 で返る。
 */
export async function runBulkWrite<Row, Artifact>(
  adapter: Pick<PlatformAdapter, "listNamespaces" | "listRepositories">,
  params: BulkWriteParams,
  definition: BulkWriteDefinition<Row, Artifact>,
): Promise<ExitCode> {
  const selection = await selectTargetRepositories(adapter, params)
  const now = new Date()

  const print = (
    previewReport: BulkReport<Row>,
    resultReport: BulkReport<Artifact> | undefined,
  ) => {
    if (params.json) {
      console.log(
        JSON.stringify(
          toJson(
            definition,
            selection.namespace,
            now,
            previewReport,
            resultReport,
          ),
        ),
      )
      return
    }
    printPreview(definition, previewReport)
    if (resultReport === undefined) return
    console.log()
    if (resultReport.outcomes.length === 0) {
      console.log("実行の対象がありません。")
      return
    }
    printResult(definition, resultReport)
  }

  if (selection.repositories.length === 0) {
    if (params.json) {
      print({ outcomes: [], succeeded: 0, failed: 0 }, undefined)
    } else {
      console.log("対象リポジトリがありません。")
    }
    return exitCodeForFailures(selection.listingFailed)
  }

  const previewReport = await runBulk(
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
      return definition.previewRow(repository, now, defaultBranch)
    },
    { concurrency: params.concurrency },
  )

  if (params.dryRun) {
    print(previewReport, undefined)
    return exitCodeForFailures(selection.listingFailed + previewReport.failed)
  }

  if (
    WRITE_OPERATION_CONFIRMATIONS[definition.kind] !== undefined &&
    !params.yes
  ) {
    print(previewReport, undefined)
    console.error(
      "この操作は確認が必要です。実行するには --yes を付けてください(--dry-run でプレビューだけ確認できます)。",
    )
    return 1
  }

  const targetRepositories: RepositoryRef[] = []
  const rowByPath = new Map<string, Row>()
  for (const outcome of previewReport.outcomes) {
    if (outcome.status !== "fulfilled") continue
    if (!definition.isTarget(outcome.value)) continue
    targetRepositories.push(outcome.repository)
    rowByPath.set(repositoryPath(outcome.repository), outcome.value)
  }

  const resultReport = await runBulk(
    targetRepositories,
    async (repository) => {
      const row = rowByPath.get(repositoryPath(repository))
      if (row === undefined) {
        throw new Error(
          `実行する行が見つかりません: ${repositoryPath(repository)}`,
        )
      }
      return definition.execute(row)
    },
    { concurrency: params.concurrency },
  )

  print(previewReport, resultReport)
  return exitCodeForFailures(
    selection.listingFailed + previewReport.failed + resultReport.failed,
  )
}
