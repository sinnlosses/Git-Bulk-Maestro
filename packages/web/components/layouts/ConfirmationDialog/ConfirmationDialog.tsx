"use client"

import { useConfirmationDialog } from "./hooks/useConfirmationDialog"
import { PresentationalConfirmationDialog } from "./PresentationalConfirmationDialog"

/**
 * 危険操作の実行の直前に出す確認。`AppLayout` に常駐させ、実行の開始と失敗分のみの再実行の
 * どちらからでも同じダイアログが開く(確認の待ちは `features/execution` が持つ)。
 */
export function ConfirmationDialog() {
  const state = useConfirmationDialog()

  return <PresentationalConfirmationDialog state={state} />
}
