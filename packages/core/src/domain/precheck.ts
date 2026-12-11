import type { PlatformAdapter } from "../platform/adapter"
import type { PatternResolution } from "./pattern"
import { latestReleaseTag } from "./pattern"
import type { RepositoryRef, Tag } from "./types"

/**
 * タグ作成の事前チェック結果。
 *
 * `docs/glossary.md`「事前チェック」の定義どおり、追加のリクエストなしで分かる範囲だけを
 * 判定する。`clear` は「今の情報では問題が見つからなかった」という意味であり、実行が必ず
 * 成功することを保証しない(タグ保護と書き込み権限は含めていないため、実行時に失敗しうる)。
 */
export type TagPrecheckResult =
  | { status: "clear" }
  | { status: "duplicate-tag-name"; name: string }
  | { status: "no-commits-since-latest-tag" }
  | { status: "cannot-resolve-name"; reason: string }

/**
 * `evaluateTagPrecheck()` の入力。すでに取得済みの情報だけを渡し、この関数の中では
 * 追加のリクエストを発生させない。
 */
export interface TagPrecheckInput {
  repository: RepositoryRef
  /** このリポジトリの既存タグ一覧。同名判定に使う。 */
  existingTags: readonly Tag[]
  /** パターンモード・個別入力モードのどちらもこの型で受け取る(個別入力は常に `resolved`)。 */
  nameResolution: PatternResolution
  /** 対象ブランチがこのリポジトリに存在するか。 */
  hasTargetBranch: boolean
  /** 対象ブランチの最新タグ以降にコミットがあるか。`hasTargetBranch` が false の間は無視する。 */
  hasCommitsSinceLatestTag: boolean
}

/**
 * タグ作成の事前チェックを計算する。
 *
 * 一覧の「状態」列には1つの結果しか出せないため、名前が決まらない→同名衝突→差分なしの順で
 * 最初に該当したものを返す。名前が決まらなければ他のチェックは意味を持たず、同名衝突は
 * 差分の有無によらず作成できないため、この順序にしてある。
 */
export function evaluateTagPrecheck(
  input: TagPrecheckInput,
): TagPrecheckResult {
  if (input.nameResolution.status === "unresolved") {
    return {
      status: "cannot-resolve-name",
      reason: input.nameResolution.reason,
    }
  }

  const name = input.nameResolution.value
  if (input.existingTags.some((tag) => tag.name === name)) {
    return { status: "duplicate-tag-name", name }
  }

  // 対象ブランチが無ければ比較対象のコミットが無いため、「差分がない」とは判定しない。
  // 対象ブランチの有無そのものは一覧でリポジトリ名の横に別途警告として出す
  // (`docs/requirements.md`「タグ作成 / 一覧」)ため、ここでは扱わない。
  if (input.hasTargetBranch && !input.hasCommitsSinceLatestTag) {
    return { status: "no-commits-since-latest-tag" }
  }

  return { status: "clear" }
}

/**
 * 事前チェックの結果から、タグ作成の対象にするかを決める。
 *
 * 「同名のタグがある」「自動採番できない」は名前が作れない/衝突するので常に除外する。
 * 「差分がない」は既定で除外し、`includeUnchanged`(要件の「差分がないリポジトリも対象に
 * 含める」)がオンのときだけ対象にする(`docs/requirements.md`「タグ作成 / 一覧」)。
 */
export function isTagCreationTarget(
  precheck: TagPrecheckResult,
  includeUnchanged: boolean,
): boolean {
  switch (precheck.status) {
    case "duplicate-tag-name":
    case "cannot-resolve-name":
      return false
    case "no-commits-since-latest-tag":
      return includeUnchanged
    case "clear":
      return true
  }
}

/**
 * 事前チェックの結果を短い1文にする。
 *
 * CLI と Web が同じ文面を出すために `core` に置く(表示の組み立ては呼び出し側だが、
 * 何と呼ぶかは1箇所で決める。`platform/labels.ts` と同じ考え方)。
 */
export function describeTagPrecheck(precheck: TagPrecheckResult): string {
  switch (precheck.status) {
    case "clear":
      return "問題なし"
    case "duplicate-tag-name":
      return `同名のタグがあります: ${precheck.name}`
    case "no-commits-since-latest-tag":
      return "差分がありません"
    case "cannot-resolve-name":
      return precheck.reason
  }
}

/** タグ作成のプレビュー1行。CLI と Web が同じ形を使う。 */
export interface TagPreviewRow {
  repository: RepositoryRef
  latestTag: Tag | undefined
  newTagResolution: PatternResolution
  hasTargetBranch: boolean
  precheck: TagPrecheckResult
}

/**
 * 1リポジトリぶんの事前チェックを組み立てる。CLI と Web が同じ手順を使うため `core` に置く。
 *
 * タグ名の決め方(パターンか個別入力か)は呼び出し側が `resolveName` で渡す。既存タグを
 * 取得してからでないと `{next-patch}` などを解決できないため、解決済みの名前ではなく関数で受け取る。
 *
 * 対象ブランチの有無だけを読み取り専用で確かめる手段がアダプタに無い(`hasCommitsSince` は
 * 比較対象のタグが必須)。既存タグがある場合に限り `hasCommitsSince` を試し、失敗を
 * 「対象ブランチが無い」とみなす。既存タグが無いリポジトリではこの判定自体ができない
 * (実行時に `createTag` が同じ理由で失敗する)。
 */
export async function computeTagPreviewRow(
  adapter: Pick<PlatformAdapter, "listTags" | "hasCommitsSince">,
  repository: RepositoryRef,
  ref: string,
  resolveName: (
    repository: RepositoryRef,
    existingTags: readonly Tag[],
  ) => PatternResolution,
): Promise<TagPreviewRow> {
  const existingTags = await adapter.listTags(repository)
  const latestTag = latestReleaseTag(existingTags)
  const newTagResolution = resolveName(repository, existingTags)

  let hasTargetBranch = true
  let hasCommitsSinceLatestTag = true
  if (latestTag !== undefined) {
    try {
      hasCommitsSinceLatestTag = await adapter.hasCommitsSince(
        repository,
        latestTag,
        ref,
      )
    } catch {
      hasTargetBranch = false
    }
  }

  const precheck = evaluateTagPrecheck({
    repository,
    existingTags,
    nameResolution: newTagResolution,
    hasTargetBranch,
    hasCommitsSinceLatestTag,
  })

  return { repository, latestTag, newTagResolution, hasTargetBranch, precheck }
}
