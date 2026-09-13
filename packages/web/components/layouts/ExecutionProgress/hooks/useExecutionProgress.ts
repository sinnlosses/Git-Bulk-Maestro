"use client"

import { repositoryPath } from "@git-bulk-maestro/core"
import { useCallback, useState } from "react"
import {
  describeWriteRunRejection,
  type RunArtifact,
  summarizeRun,
  useExecution,
  type WriteRunOutcome,
} from "../../../../features/execution"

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

// 作られたものの見せ方。種別を足したときに型エラーで気づけるよう `default` を置かない。
function artifactCells(artifact: RunArtifact): {
  name: string
  url: string | undefined
} {
  switch (artifact.kind) {
    case "tag":
      return { name: artifact.tag.name, url: artifact.tag.webUrl }
  }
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
  const { name, url } = artifactCells(outcome.value)
  return {
    path,
    succeeded: true,
    reason: undefined,
    artifactName: name,
    artifactUrl: url,
  }
}

export function useExecutionProgress(): ExecutionProgressState {
  const { state, retryFailed, dismiss } = useExecution()
  const [notice, setNotice] = useState<string | undefined>(undefined)

  const handleRetryFailed = useCallback(() => {
    const result = retryFailed()
    setNotice(
      result.status === "started"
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
    succeeded: summary.succeeded,
    failed: summary.failed,
    rows: state.run.outcomes.map(toRow),
    canRetryFailed: summary.failed > 0,
    retryFailed: handleRetryFailed,
    notice,
    dismiss,
  }
}
