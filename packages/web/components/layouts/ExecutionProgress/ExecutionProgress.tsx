"use client"

import { useExecutionProgress } from "./hooks/useExecutionProgress"
import { PresentationalExecutionProgress } from "./PresentationalExecutionProgress"

/**
 * 画面の隅に出し続ける実行の進行状況。
 *
 * `AppLayout` に常駐させるため、どの画面にいても見える(実行の状態は
 * `features/execution` が持っていて、画面遷移では消えない)。
 */
export function ExecutionProgress() {
  const state = useExecutionProgress()

  return <PresentationalExecutionProgress state={state} />
}
