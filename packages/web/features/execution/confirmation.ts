import {
  describeWriteChange,
  WRITE_OPERATION_CONFIRMATIONS,
} from "@git-bulk-maestro/core"
import type { WriteRunItem } from "./types"

/** 同じ内容の変更をまとめた1行。 */
export interface ConfirmationChange {
  text: string
  count: number
}

/** 実行の直前に利用者へ見せる確認の内容。 */
export interface ConfirmationRequest {
  /** 一致するまで実行のボタンを有効にしない、タイプ入力の操作名。 */
  phrase: string
  /** 影響を伝える1文。 */
  caution: string
  /** 対象の件数。 */
  count: number
  /** 変更の内容。同じ変更はまとめて件数を持つ。 */
  changes: readonly ConfirmationChange[]
}

/**
 * 実行の対象から、確認の内容を決める。確認の要否は `core` の操作の定義が持つので、ここでは
 * 操作の種別を分岐しない。確認の要らない操作と、対象が空のときは `undefined`。
 * 失敗分のみの再実行も同じ関数を通る(保持した入力を絞っただけで、種別は変わらない)。
 */
export function confirmationOf(
  items: readonly WriteRunItem[],
): ConfirmationRequest | undefined {
  const [first] = items
  if (first === undefined) return undefined
  const definition = WRITE_OPERATION_CONFIRMATIONS[first.input.kind]
  if (definition === undefined) return undefined

  const counts = new Map<string, number>()
  for (const item of items) {
    const text = describeWriteChange(item.input)
    if (text === undefined) continue
    counts.set(text, (counts.get(text) ?? 0) + 1)
  }
  return {
    phrase: definition.phrase,
    caution: definition.caution,
    count: items.length,
    changes: [...counts].map(([text, count]) => ({ text, count })),
  }
}

/** タイプ入力が操作名と完全に一致するか。前後の空白と大文字小文字も区別する。 */
export function isPhraseMatched(input: string, phrase: string): boolean {
  return input === phrase
}
