"use client"

import { type RefObject, useCallback, useRef, useState } from "react"
import {
  type ConfirmationChange,
  isPhraseMatched,
  useExecution,
} from "../../../../features/execution"

export interface ConfirmationDialogContent {
  operationLabel: string
  phrase: string
  caution: string
  count: number
  changes: readonly ConfirmationChange[]
}

export interface ConfirmationDialogState {
  open: boolean
  /** 閉じるときの動きの間も文面を保つため、閉じた後も直前の内容を持つ。開いたことが無ければ `undefined`。 */
  content: ConfirmationDialogContent | undefined
  typed: string
  setTyped: (value: string) => void
  /** タイプ入力が操作名と完全に一致している。 */
  matched: boolean
  confirm: () => void
  cancel: () => void
  /** 開いたとき、フォーカスのあった要素を覚えて、入力欄へフォーカスを移す。 */
  onOpenAutoFocus: (event: Event) => void
  /** 閉じたとき、開く前にフォーカスのあった要素へ戻す。 */
  onCloseAutoFocus: (event: Event) => void
  inputRef: RefObject<HTMLInputElement | null>
}

/** 確認が要る操作(`features/execution` の `confirmation`)のダイアログの状態。 */
export function useConfirmationDialog(): ConfirmationDialogState {
  const { pending, confirmPending, cancelPending } = useExecution()
  const confirmation = pending?.view
  const [typed, setTyped] = useState("")
  const lastContentRef = useRef<ConfirmationDialogContent | undefined>(
    undefined,
  )
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  if (confirmation !== undefined) lastContentRef.current = confirmation
  const content = lastContentRef.current

  const cancel = useCallback(() => {
    setTyped("")
    cancelPending()
  }, [cancelPending])

  const confirm = useCallback(() => {
    setTyped("")
    confirmPending()
  }, [confirmPending])

  const onOpenAutoFocus = useCallback((event: Event) => {
    const active = document.activeElement
    returnFocusRef.current = active instanceof HTMLElement ? active : null
    event.preventDefault()
    inputRef.current?.focus()
  }, [])

  const onCloseAutoFocus = useCallback((event: Event) => {
    event.preventDefault()
    const target = returnFocusRef.current
    returnFocusRef.current = null
    if (target?.isConnected) target.focus()
  }, [])

  return {
    open: confirmation !== undefined,
    content,
    typed,
    setTyped,
    matched:
      confirmation !== undefined && isPhraseMatched(typed, confirmation.phrase),
    confirm,
    cancel,
    onOpenAutoFocus,
    onCloseAutoFocus,
    inputRef,
  }
}
