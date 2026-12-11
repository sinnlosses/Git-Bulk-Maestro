import type { PlatformAdapter } from "../platform/adapter"
import type { Branch, RepositoryRef } from "./types"

/**
 * デフォルトブランチ変更の事前チェック結果。
 *
 * 「既にデフォルトブランチである」は一覧の `defaultBranch` から追加のリクエストなしで分かり、
 * 「ブランチが無い」は名前を指定した1リクエストで分かる範囲だけを判定する。`clear` は実行の
 * 成功を保証しない(書き込み権限は含めていないため)。
 */
export type DefaultBranchPrecheckResult =
  | { status: "clear" }
  | { status: "already-default"; branch: string }
  | { status: "missing-branch"; branch: string }

export interface DefaultBranchPrecheckInput {
  /** 新しいデフォルトブランチ。 */
  branch: string
  /** 一覧で分かっている、現在のデフォルトブランチ。 */
  currentDefaultBranch: string
  /** 新しいブランチがこのリポジトリにあるか。既にデフォルトの間は調べない。 */
  branchExists: boolean | undefined
}

/**
 * デフォルトブランチ変更の事前チェックを計算する。
 *
 * 一覧の「事前チェック」列には1つの結果しか出せないため、既にデフォルトである→ブランチが無い
 * の順で最初に該当したものを返す。
 */
export function evaluateDefaultBranchPrecheck(
  input: DefaultBranchPrecheckInput,
): DefaultBranchPrecheckResult {
  if (input.branch === input.currentDefaultBranch) {
    return { status: "already-default", branch: input.branch }
  }
  if (input.branchExists === false) {
    return { status: "missing-branch", branch: input.branch }
  }
  return { status: "clear" }
}

/** 事前チェックの結果から、デフォルトブランチ変更の対象にするかを決める。問題が無いものだけが対象。 */
export function isDefaultBranchTarget(
  precheck: DefaultBranchPrecheckResult,
): boolean {
  return precheck.status === "clear"
}

/** 事前チェックの結果を短い1文にする。CLI と Web が同じ文面を出すために `core` に置く。 */
export function describeDefaultBranchPrecheck(
  precheck: DefaultBranchPrecheckResult,
): string {
  switch (precheck.status) {
    case "clear":
      return "問題なし"
    case "already-default":
      return `既にデフォルトブランチです: ${precheck.branch}`
    case "missing-branch":
      return `ブランチがありません: ${precheck.branch}`
  }
}

/** デフォルトブランチ変更のプレビュー1行。CLI と Web が同じ形を使う。 */
export interface DefaultBranchPreviewRow {
  repository: RepositoryRef
  /** 変更前(一覧のデフォルトブランチ)。 */
  current: string
  /** 新しいデフォルトブランチ。 */
  branch: string
  precheck: DefaultBranchPrecheckResult
}

/**
 * 1リポジトリぶんの事前チェックを組み立てる。既にデフォルトならリクエストせず、それ以外は
 * 新しいブランチを名前で1回引く(1リポジトリあたり最大1リクエスト)。
 */
export async function computeDefaultBranchPreviewRow(
  adapter: Pick<PlatformAdapter, "findBranch">,
  repository: RepositoryRef,
  currentDefaultBranch: string,
  branch: string,
): Promise<DefaultBranchPreviewRow> {
  const found: Branch | undefined | "skipped" =
    branch === currentDefaultBranch
      ? "skipped"
      : await adapter.findBranch(repository, branch)

  const precheck = evaluateDefaultBranchPrecheck({
    branch,
    currentDefaultBranch,
    branchExists: found === "skipped" ? undefined : found !== undefined,
  })

  return { repository, current: currentDefaultBranch, branch, precheck }
}
