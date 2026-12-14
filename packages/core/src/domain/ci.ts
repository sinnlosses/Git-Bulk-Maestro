import type { PlatformAdapter } from "../platform/adapter"
import type { CiWorkflowRequirement } from "../platform/labels"
import type { CiRun, CiRunStatus, RepositoryRef } from "./types"

/**
 * CI 実行の事前チェック結果。
 *
 * CI の設定が無い・手動での開始を許していない・権限が無いは、設定ファイルの中身を読まないと
 * 確実に分からないため含めない(実行時の失敗の理由として出る)。
 */
export type CiPrecheckResult =
  | { status: "clear" }
  | { status: "missing-branch"; branch: string }
  | { status: "missing-workflow"; workflow: string }

export interface CiPrecheckInput {
  branch: string
  branchExists: boolean
  /** 入力されたワークフロー。ワークフローの入力が要らないプラットフォームでは `undefined`。 */
  workflow: string | undefined
  /** ワークフローがあるか。調べていなければ `undefined`。 */
  workflowExists: boolean | undefined
}

/** 事前チェックを計算する。一覧には1つの結果しか出せないため、ブランチが無い→ワークフローが無いの順。 */
export function evaluateCiPrecheck(input: CiPrecheckInput): CiPrecheckResult {
  if (!input.branchExists) {
    return { status: "missing-branch", branch: input.branch }
  }
  if (input.workflow !== undefined && input.workflowExists === false) {
    return { status: "missing-workflow", workflow: input.workflow }
  }
  return { status: "clear" }
}

/** 事前チェックの結果から、CI 実行の対象にするかを決める。問題が無いものだけが対象。 */
export function isCiTarget(precheck: CiPrecheckResult): boolean {
  return precheck.status === "clear"
}

/** 事前チェックの結果を短い1文にする。CLI と Web が同じ文面を出すために `core` に置く。 */
export function describeCiPrecheck(precheck: CiPrecheckResult): string {
  switch (precheck.status) {
    case "clear":
      return "問題なし"
    case "missing-branch":
      return `ブランチがありません: ${precheck.branch}`
    case "missing-workflow":
      return `ワークフローがありません: ${precheck.workflow}`
  }
}

const CI_RUN_STATUS_LABELS: Readonly<Record<CiRunStatus, string>> = {
  waiting: "待機中",
  running: "実行中",
  succeeded: "成功",
  failed: "失敗",
  canceled: "キャンセル",
  other: "その他",
}

/** CiRun の状態の表示語。CiRun が1つも無いブランチ(`undefined`)は「実行なし」。 */
export function describeCiRunStatus(status: CiRunStatus | undefined): string {
  return status === undefined ? "実行なし" : CI_RUN_STATUS_LABELS[status]
}

/** CI 実行のプレビュー1行。CLI と Web が同じ形を使う。 */
export interface CiPreviewRow {
  repository: RepositoryRef
  /** 解決後のブランチ名。 */
  branch: string
  /** そのブランチの直近の CiRun。無ければ `undefined`。 */
  latest: CiRun | undefined
  precheck: CiPrecheckResult
}

export interface CiPreviewOptions {
  /** 解決後のブランチ名。 */
  branch: string
  workflow: string | undefined
  /** `ciWorkflowRequirement()` の値。`"none"` のときはワークフローを確かめない。 */
  workflowRequirement: CiWorkflowRequirement
}

/**
 * 1リポジトリぶんのプレビュー行を組み立てる。ブランチを名前で引き、無ければそこで終える。
 * あれば、ワークフローの入力が要るプラットフォームだけワークフローを確かめ、直近の CiRun を引く。
 */
export async function computeCiPreviewRow(
  adapter: Pick<
    PlatformAdapter,
    "findBranch" | "findWorkflow" | "findLatestCiRun"
  >,
  repository: RepositoryRef,
  options: CiPreviewOptions,
): Promise<CiPreviewRow> {
  const { branch } = options
  const workflow =
    options.workflowRequirement === "required" ? options.workflow : undefined

  const found = await adapter.findBranch(repository, branch)
  if (found === undefined) {
    return {
      repository,
      branch,
      latest: undefined,
      precheck: evaluateCiPrecheck({
        branch,
        branchExists: false,
        workflow,
        workflowExists: undefined,
      }),
    }
  }

  const [workflowExists, latest] = await Promise.all([
    workflow === undefined
      ? Promise.resolve(undefined)
      : adapter.findWorkflow(repository, workflow),
    adapter.findLatestCiRun(repository, branch),
  ])
  return {
    repository,
    branch,
    latest,
    precheck: evaluateCiPrecheck({
      branch,
      branchExists: true,
      workflow,
      workflowExists,
    }),
  }
}

/** `gcon ci status` の1行。 */
export interface CiStatusRow {
  repository: RepositoryRef
  branch: string
  latest: CiRun | undefined
}

/** 1リポジトリぶんの直近の CiRun を引く。ブランチの有無は見ない(無いブランチは「実行なし」になる)。 */
export async function computeCiStatusRow(
  adapter: Pick<PlatformAdapter, "findLatestCiRun">,
  repository: RepositoryRef,
  branch: string,
): Promise<CiStatusRow> {
  return {
    repository,
    branch,
    latest: await adapter.findLatestCiRun(repository, branch),
  }
}
