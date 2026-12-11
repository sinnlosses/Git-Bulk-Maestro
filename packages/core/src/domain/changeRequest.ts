import type { PlatformAdapter } from "../platform/adapter"
import type { PatternFormats, PatternResolution } from "./pattern"
import { parsePattern, resolvePattern } from "./pattern"
import type { ChangeRequest, RepositoryRef } from "./types"

/**
 * 変更リクエストのタイトルのパターンで使えるプレースホルダ名の一覧。
 *
 * `{source}` と `{target}` はブランチの組、残りはタグ作成と同じ規則(`resolvePattern()`)で解決する。
 * `{next-major}` などの採番は既存タグを基準にするもので、タイトルには意味を持たないため含めない。
 */
export const CHANGE_REQUEST_PLACEHOLDER_NAMES: readonly string[] = [
  "source",
  "target",
  "repo",
  "namespace",
  "date",
  "datetime",
]

const CHANGE_REQUEST_PLACEHOLDERS: ReadonlySet<string> = new Set(
  CHANGE_REQUEST_PLACEHOLDER_NAMES,
)

export interface ChangeRequestTitleContext {
  repository: RepositoryRef
  /** 解決済みのソースブランチ。 */
  source: string
  /** 解決済みのターゲットブランチ(省略時の既定ブランチを含む)。 */
  target: string
  /** プレビューを出した時点の日時。実行まで固定して使う。 */
  now: Date
  formats?: PatternFormats
}

/**
 * タイトルのパターンを解決する。使えない・不明なプレースホルダがあれば解決できない扱いにする。
 */
export function resolveChangeRequestTitle(
  pattern: string,
  context: ChangeRequestTitleContext,
): PatternResolution {
  const parsed = parsePattern(pattern)
  if (!parsed.ok) {
    return { status: "unresolved", reason: parsed.reason }
  }

  let value = ""
  for (const token of parsed.tokens) {
    if (token.kind === "literal") {
      value += token.text
      continue
    }
    if (!CHANGE_REQUEST_PLACEHOLDERS.has(token.name)) {
      return {
        status: "unresolved",
        reason: token.known
          ? `変更リクエストのタイトルでは使えないプレースホルダです: {${token.name}}`
          : `不明なプレースホルダです: {${token.name}}`,
      }
    }
    if (token.name === "source") {
      value += context.source
    } else if (token.name === "target") {
      value += context.target
    } else {
      const resolved = resolvePattern(
        `{${token.name}}`,
        context.repository,
        [],
        context.now,
        context.formats,
      )
      if (resolved.status === "unresolved") return resolved
      value += resolved.value
    }
  }

  return { status: "resolved", value }
}

/** ターゲットが空なら、そのリポジトリの既定ブランチを使う。 */
export function resolveChangeRequestTarget(
  target: string,
  defaultBranch: string,
): string {
  return target.trim().length === 0 ? defaultBranch : target.trim()
}

/**
 * 変更リクエスト作成の事前チェック結果。
 *
 * ソースの取得・ターゲットの取得・2点間の比較・同じ組のオープンな変更リクエストの検索の
 * 4リクエストで分かる範囲だけを判定する。`clear` は実行の成功を保証しない(ブランチ保護と
 * 書き込み権限は含めていないため)。
 */
export type ChangeRequestPrecheckResult =
  | { status: "clear" }
  | { status: "cannot-resolve-title"; reason: string }
  | { status: "missing-source-branch"; source: string }
  | { status: "missing-target-branch"; target: string }
  | { status: "same-branch"; branch: string }
  | { status: "no-difference"; source: string; target: string }
  | { status: "existing-change-request"; existing: ChangeRequest }

export interface ChangeRequestPrecheckInput {
  source: string
  target: string
  titleResolution: PatternResolution
  /** ソースブランチがこのリポジトリにあるか。 */
  sourceExists: boolean
  /** ターゲットブランチがこのリポジトリにあるか。 */
  targetExists: boolean
  /** ソースがターゲットより先のコミットを持つか。ブランチが欠けている間は調べようがない。 */
  hasDifference: boolean | undefined
  /** 同じ組のオープンな変更リクエスト。無い・調べていないときは `undefined`。 */
  existingChangeRequest: ChangeRequest | undefined
}

/**
 * 変更リクエスト作成の事前チェックを計算する。
 *
 * 一覧の「事前チェック」列には1つの結果しか出せないため、タイトルが決まらない→ソースが無い→
 * ターゲットが無い→ソースとターゲットが同じ→差分がない→既存の変更リクエストの順で最初に
 * 該当したものを返す。
 */
export function evaluateChangeRequestPrecheck(
  input: ChangeRequestPrecheckInput,
): ChangeRequestPrecheckResult {
  if (input.titleResolution.status === "unresolved") {
    return {
      status: "cannot-resolve-title",
      reason: input.titleResolution.reason,
    }
  }
  if (!input.sourceExists) {
    return { status: "missing-source-branch", source: input.source }
  }
  if (!input.targetExists) {
    return { status: "missing-target-branch", target: input.target }
  }
  if (input.source === input.target) {
    return { status: "same-branch", branch: input.source }
  }
  if (input.hasDifference === false) {
    return {
      status: "no-difference",
      source: input.source,
      target: input.target,
    }
  }
  if (input.existingChangeRequest !== undefined) {
    return {
      status: "existing-change-request",
      existing: input.existingChangeRequest,
    }
  }
  return { status: "clear" }
}

/** 事前チェックの結果から、変更リクエスト作成の対象にするかを決める。問題が無いものだけが対象。 */
export function isChangeRequestTarget(
  precheck: ChangeRequestPrecheckResult,
): boolean {
  return precheck.status === "clear"
}

/** 事前チェックの結果を短い1文にする。CLI と Web が同じ文面を出すために `core` に置く。 */
export function describeChangeRequestPrecheck(
  precheck: ChangeRequestPrecheckResult,
): string {
  switch (precheck.status) {
    case "clear":
      return "問題なし"
    case "cannot-resolve-title":
      return precheck.reason
    case "missing-source-branch":
      return `ソースブランチがありません: ${precheck.source}`
    case "missing-target-branch":
      return `ターゲットブランチがありません: ${precheck.target}`
    case "same-branch":
      return `ソースとターゲットが同じです: ${precheck.branch}`
    case "no-difference":
      return `取り込む差分がありません: ${precheck.source} → ${precheck.target}`
    case "existing-change-request":
      return `オープンな変更リクエストが既にあります: #${precheck.existing.number}`
  }
}

/** 変更リクエスト作成のプレビュー1行。CLI と Web が同じ形を使う。 */
export interface ChangeRequestPreviewRow {
  repository: RepositoryRef
  source: string
  /** 解決後のターゲット。入力が空なら、このリポジトリの既定ブランチ。 */
  target: string
  titleResolution: PatternResolution
  precheck: ChangeRequestPrecheckResult
}

export interface ChangeRequestPreviewInput {
  source: string
  /** 入力のまま。空なら既定ブランチを使う。 */
  target: string
  titlePattern: string
  /** プレビューを出した時点の日時。 */
  now: Date
  formats?: PatternFormats
}

/**
 * 1リポジトリぶんの事前チェックを組み立てる。ソースとターゲットをそれぞれ名前で引き、両方が
 * あって別のブランチなら、2点間の比較と同じ組のオープンな変更リクエストの検索を行う
 * (1リポジトリあたり最大4リクエスト)。CLI と Web が同じ手順を使うため `core` に置く。
 */
export async function computeChangeRequestPreviewRow(
  adapter: Pick<
    PlatformAdapter,
    "findBranch" | "hasCommitsAhead" | "findOpenChangeRequest"
  >,
  repository: RepositoryRef,
  defaultBranch: string,
  input: ChangeRequestPreviewInput,
): Promise<ChangeRequestPreviewRow> {
  const target = resolveChangeRequestTarget(input.target, defaultBranch)
  const titleResolution = resolveChangeRequestTitle(input.titlePattern, {
    repository,
    source: input.source,
    target,
    now: input.now,
    formats: input.formats,
  })

  const [sourceBranch, targetBranch] = await Promise.all([
    adapter.findBranch(repository, input.source),
    adapter.findBranch(repository, target),
  ])
  const comparable =
    sourceBranch !== undefined &&
    targetBranch !== undefined &&
    input.source !== target

  const [hasDifference, existingChangeRequest] = comparable
    ? await Promise.all([
        adapter.hasCommitsAhead(repository, input.source, target),
        adapter.findOpenChangeRequest(repository, input.source, target),
      ])
    : [undefined, undefined]

  const precheck = evaluateChangeRequestPrecheck({
    source: input.source,
    target,
    titleResolution,
    sourceExists: sourceBranch !== undefined,
    targetExists: targetBranch !== undefined,
    hasDifference,
    existingChangeRequest,
  })

  return {
    repository,
    source: input.source,
    target,
    titleResolution,
    precheck,
  }
}
