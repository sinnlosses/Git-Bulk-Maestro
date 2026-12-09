import type { PlatformAdapter } from "../platform/adapter"
import type { PatternFormats, PatternResolution } from "./pattern"
import { parsePattern, resolvePattern } from "./pattern"
import type { Branch, RepositoryRef } from "./types"

/**
 * ブランチ作成のパターンで使えるプレースホルダ名の一覧。
 *
 * タグ作成と同じ分解・解決の規則(`resolvePattern()`)を使うが、`{next-major}` などの採番は
 * 既存タグを基準にするもので、ブランチ名には意味を持たないため含めない。
 */
export const BRANCH_PLACEHOLDER_NAMES: readonly string[] = [
  "date",
  "datetime",
  "repo",
  "namespace",
]

const BRANCH_PLACEHOLDERS: ReadonlySet<string> = new Set(
  BRANCH_PLACEHOLDER_NAMES,
)

/**
 * パターン文字列を、指定したリポジトリと現在時刻に基づいて実際のブランチ名に解決する。
 *
 * `now` を引数で受け取るのはタグ作成と同じ理由で、プレビューを出した時点の日時を実行まで
 * 固定して使うため。ブランチ名に使えないプレースホルダ(採番系を含む)は解決できない扱いにする。
 */
export function resolveBranchPattern(
  pattern: string,
  repository: RepositoryRef,
  now: Date,
  formats: PatternFormats = {},
): PatternResolution {
  const parsed = parsePattern(pattern)
  if (!parsed.ok) {
    return { status: "unresolved", reason: parsed.reason }
  }

  for (const token of parsed.tokens) {
    if (token.kind === "placeholder" && !BRANCH_PLACEHOLDERS.has(token.name)) {
      return {
        status: "unresolved",
        reason: `ブランチ名では使えないプレースホルダです: {${token.name}}`,
      }
    }
  }

  // 採番系を上で除外しているので、既存タグは解決に使われない。
  return resolvePattern(pattern, repository, [], now, formats)
}

/**
 * ブランチ作成の事前チェック結果。
 *
 * 元ブランチと作るブランチ名をそれぞれ1回ずつ引けば分かる範囲だけを判定する(ブランチ一覧を
 * 全件取ると、ブランチの多いリポジトリでページングが要るため、名前を指定して引く)。
 * `clear` は実行の成功を保証しない(ブランチ保護と書き込み権限は含めていないため)。
 */
export type BranchPrecheckResult =
  | { status: "clear" }
  | { status: "cannot-resolve-name"; reason: string }
  | { status: "missing-source-branch"; source: string }
  | { status: "duplicate-branch-name"; name: string }

export interface BranchPrecheckInput {
  /** 作成元のブランチ名。 */
  source: string
  /** 作成元のブランチ。このリポジトリに無ければ `undefined`。 */
  sourceBranch: Branch | undefined
  nameResolution: PatternResolution
  /**
   * 解決したブランチ名と同名の既存ブランチ。無ければ `undefined`。名前が決まらない間は
   * 調べようがないので `undefined` を渡す。
   */
  existingBranch: Branch | undefined
}

/**
 * ブランチ作成の事前チェックを計算する。
 *
 * 一覧の「事前チェック」列には1つの結果しか出せないため、名前が決まらない→元ブランチが無い→
 * 同名衝突の順で最初に該当したものを返す。
 */
export function evaluateBranchPrecheck(
  input: BranchPrecheckInput,
): BranchPrecheckResult {
  if (input.nameResolution.status === "unresolved") {
    return {
      status: "cannot-resolve-name",
      reason: input.nameResolution.reason,
    }
  }

  if (input.sourceBranch === undefined) {
    return { status: "missing-source-branch", source: input.source }
  }

  if (input.existingBranch !== undefined) {
    return {
      status: "duplicate-branch-name",
      name: input.nameResolution.value,
    }
  }

  return { status: "clear" }
}

/** 事前チェックの結果から、ブランチ作成の対象にするかを決める。問題が無いものだけが対象。 */
export function isBranchCreationTarget(
  precheck: BranchPrecheckResult,
): boolean {
  return precheck.status === "clear"
}

/** 事前チェックの結果を短い1文にする。CLI と Web が同じ文面を出すために `core` に置く。 */
export function describeBranchPrecheck(precheck: BranchPrecheckResult): string {
  switch (precheck.status) {
    case "clear":
      return "問題なし"
    case "cannot-resolve-name":
      return precheck.reason
    case "missing-source-branch":
      return `元ブランチがありません: ${precheck.source}`
    case "duplicate-branch-name":
      return `同名のブランチがあります: ${precheck.name}`
  }
}

/** ブランチ作成のプレビュー1行。CLI と Web が同じ形を使う。 */
export interface BranchPreviewRow {
  repository: RepositoryRef
  newBranchResolution: PatternResolution
  precheck: BranchPrecheckResult
}

/**
 * 1リポジトリぶんの事前チェックを組み立てる。元ブランチと、作るブランチ名をそれぞれ
 * 名前で引く(1リポジトリあたり最大2リクエスト)。CLI と Web が同じ手順を使うため `core` に置く。
 */
export async function computeBranchPreviewRow(
  adapter: Pick<PlatformAdapter, "findBranch">,
  repository: RepositoryRef,
  source: string,
  resolution: PatternResolution,
): Promise<BranchPreviewRow> {
  const [sourceBranch, existingBranch] = await Promise.all([
    adapter.findBranch(repository, source),
    resolution.status === "resolved"
      ? adapter.findBranch(repository, resolution.value)
      : Promise.resolve(undefined),
  ])

  const precheck = evaluateBranchPrecheck({
    source,
    sourceBranch,
    nameResolution: resolution,
    existingBranch,
  })

  return { repository, newBranchResolution: resolution, precheck }
}
