import type { PatternResolution } from "./pattern"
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
