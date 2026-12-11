"use client"

import { describeWriteArtifact, repositoryPath } from "@git-bulk-maestro/core"
import { usePathname } from "next/navigation"
import { useCallback, useState } from "react"
import {
  describeWriteRunRejection,
  summarizeRun,
  useExecution,
  type WriteRunOutcome,
} from "../../../../features/execution"
import { isNavItemActive, NAV_GROUPS } from "../../../../lib/navGroups"

/** 結果一覧の1行。作られたもののリンクは、プラットフォームが URL を返した場合だけ付く。 */
export interface ExecutionResultRow {
  path: string
  succeeded: boolean
  /** 失敗の理由。成功した行では undefined。 */
  reason: string | undefined
  /** 作られたものの名前。失敗した行では undefined。 */
  artifactName: string | undefined
  artifactUrl: string | undefined
}

export type ExecutionProgressState =
  | { status: "hidden" }
  | {
      status: "running"
      operationLabel: string
      completed: number
      total: number
      failed: number
    }
  | {
      status: "finished"
      operationLabel: string
      /**
       * 実行した操作の画面を開いている。その画面の一覧が行ごとの結果を出すので、
       * ここでは件数だけを見せ、リポジトリごとの一覧は畳んでおく。
       */
      onOperationPage: boolean
      succeeded: number
      failed: number
      rows: readonly ExecutionResultRow[]
      /** 失敗が1件以上あるときだけ再実行できる。 */
      canRetryFailed: boolean
      retryFailed: () => void
      /** 再実行を始められなかった理由。 */
      notice: string | undefined
      dismiss: () => void
    }

function toRow(outcome: WriteRunOutcome): ExecutionResultRow {
  const path = repositoryPath(outcome.repository)
  if (outcome.status === "rejected") {
    return {
      path,
      succeeded: false,
      reason: outcome.reason,
      artifactName: undefined,
      artifactUrl: undefined,
    }
  }
  const { name, url } = describeWriteArtifact(outcome.value)
  return {
    path,
    succeeded: true,
    reason: undefined,
    artifactName: name,
    artifactUrl: url,
  }
}

// 操作の名前は画面の見出しとナビの項目名を兼ねる(例: 「タグ作成」)ので、名前で画面を引く。
function currentPageLabel(pathname: string): string | undefined {
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (isNavItemActive(pathname, item.href)) return item.label
    }
  }
  return undefined
}

export function useExecutionProgress(): ExecutionProgressState {
  const pathname = usePathname()
  const { state, retryFailed, dismiss } = useExecution()
  const [notice, setNotice] = useState<string | undefined>(undefined)

  const handleRetryFailed = useCallback(() => {
    const result = retryFailed()
    setNotice(
      result.status === "started" || result.status === "confirmation-required"
        ? undefined
        : describeWriteRunRejection(result),
    )
  }, [retryFailed])

  if (state.status === "idle") return { status: "hidden" }

  const summary = summarizeRun(state.run)

  if (state.status === "running") {
    return {
      status: "running",
      operationLabel: state.run.operationLabel,
      completed: summary.completed,
      total: summary.total,
      failed: summary.failed,
    }
  }

  return {
    status: "finished",
    operationLabel: state.run.operationLabel,
    onOperationPage: currentPageLabel(pathname) === state.run.operationLabel,
    succeeded: summary.succeeded,
    failed: summary.failed,
    rows: state.run.outcomes.map(toRow),
    canRetryFailed: summary.failed > 0,
    retryFailed: handleRetryFailed,
    notice,
    dismiss,
  }
}
