/**
 * 書き込み操作の失敗のうち、利用者が対処できるものの分類。
 * `forbidden` は権限が無い、`conflict` は同名のものが既にある、`rejected` はプラットフォームが
 * 作成を拒否した。
 */
export type WriteFailureKind = "forbidden" | "conflict" | "rejected"

/**
 * `rejected` の既知の原因。`dispatchDisabled` は CI の設定が手動での開始を許可していない、
 * `ciConfigMissing` は CI の設定ファイルが無い。
 */
export type RejectionCause = "dispatchDisabled" | "ciConfigMissing"

const REJECTION_CAUSE_REASONS: Record<RejectionCause, string> = {
  dispatchDisabled: "CI の設定が手動での開始を許可していません",
  ciConfigMissing: "CI の設定ファイルがありません",
}

export interface WriteFailure {
  kind: WriteFailureKind
  /** `rejected` の既知の原因。あれば文面の括弧に原文の代わりにその日本語を入れる。 */
  cause?: RejectionCause
  /** 操作の対象の呼び名(「タグ」「ブランチ」)。 */
  target: string
  /** 操作の動作(「作成」)。 */
  action: string
  /** 作ろうとした個別の名前。`conflict` の文面に使う。 */
  name: string
  /** プラットフォームの応答の原文。`rejected` の文面に使う。 */
  detail: string
}

/** 失敗の理由の文面。同じ場面の理由は、プラットフォームによらず同じ文面になる。 */
export function writeFailureReason(failure: WriteFailure): string {
  switch (failure.kind) {
    case "conflict":
      return `同名の${failure.target}が既にあります: ${failure.name}`
    case "forbidden":
      return `${failure.target}を${failure.action}する権限がありません(トークンの権限を確認してください)`
    case "rejected":
      return `${failure.target}を${failure.action}できません(${
        failure.cause === undefined
          ? failure.detail
          : REJECTION_CAUSE_REASONS[failure.cause]
      })`
  }
}

/** `writeFailureReason()` の文面を持つ `Error`。一括操作の1件の失敗の理由になる。 */
export function writeFailureError(failure: WriteFailure): Error {
  return new Error(writeFailureReason(failure))
}
