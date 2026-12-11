"use client"

import {
  computeDefaultBranchPreviewRow,
  type DefaultBranchPreviewRow,
  isDefaultBranchTarget,
  type Namespace,
  writeOperationLabel,
} from "@git-bulk-maestro/core"
import { useCallback, useEffect, useState } from "react"
import type {
  BulkReadResult,
  BulkReadSelection,
  BulkReadState,
} from "../../../../features/bulkRead"
import { useConnection } from "../../../../features/connection"
import type {
  RowRunStatuses,
  WriteRunItem,
  WriteRunSummary,
} from "../../../../features/execution"
import { useNamespace } from "../../../../features/namespace"
import {
  type PreviousRunState,
  useWriteOperation,
} from "../../../../features/writeOperation"

/** 画面の見出しと実行の進行状況に出す操作の名前。 */
export const DEFAULT_BRANCH_OPERATION_LABEL = writeOperationLabel(
  "change-default-branch",
)

const BRANCH_STORAGE_KEY = "gbm:default-branch"

function readStored(key: string): string {
  try {
    return localStorage.getItem(key) ?? ""
  } catch {
    // プライベートウィンドウなどで localStorage に触れなくても、画面は壊さず未入力として扱う。
    return ""
  }
}

function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // 保存に失敗しても、このセッション中は入力値をそのまま使う
  }
}

/** プレビューを組み立てた時点の入力の控え。実行にはこの値を使い、入力欄の現在値は使わない。 */
interface DefaultBranchPreviewSnapshot {
  /** 新しいデフォルトブランチ。 */
  branch: string
  /** プレビューを組み立てた時点の日時。「HH:MM 時点で固定」に出す。 */
  now: Date
}

export type DefaultBranchPreviewState = BulkReadState<
  BulkReadResult<DefaultBranchPreviewRow, DefaultBranchPreviewSnapshot>
>

export type DefaultBranchPageState =
  | { status: "connection-required" }
  | { status: "namespace-required" }
  | {
      status: "ready"
      namespace: Namespace
      branch: string
      setBranch: (value: string) => void
      canBuildPreview: boolean
      buildPreview: () => void
      preview: DefaultBranchPreviewState
      /** 対象リポジトリの選択。プレビューを作れるかと、作ったあとの変更。 */
      selection: BulkReadSelection
      targetCount: number
      canExecute: boolean
      execute: () => void
      executeNotice: string | undefined
      /** このプレビューから始めた実行の、行ごとの状態。キーは `repositoryPath()`。 */
      rowRunStatuses: RowRunStatuses
      /** このプレビューから始めた実行が走っている間だけ、その進み具合。 */
      runProgress: WriteRunSummary | undefined
      previousRun: PreviousRunState
      exportHistory: () => void
    }

// 対象の絞り込みは `core` の `isDefaultBranchTarget()` に任せる。変更前の名前はプレビューで
// 固定した値を持たせ、実行時に取り直さない。
function defaultBranchItems(
  preview: BulkReadResult<
    DefaultBranchPreviewRow,
    DefaultBranchPreviewSnapshot
  >,
): WriteRunItem[] {
  const items: WriteRunItem[] = []
  for (const outcome of preview.report.outcomes) {
    if (outcome.status !== "fulfilled") continue
    const row = outcome.value
    if (!isDefaultBranchTarget(row.precheck)) continue
    items.push({
      repository: row.repository,
      input: {
        kind: "change-default-branch",
        branch: row.branch,
        current: row.current,
      },
    })
  }
  return items
}

export function useDefaultBranchPage(): DefaultBranchPageState {
  const { connection } = useConnection()
  const { selected } = useNamespace()

  // 初期値はサーバーと同じ空文字にしておき、マウント後に保存値へ合わせる(ハイドレーション不一致を避ける)。
  const [branch, setBranchState] = useState("")

  const operation = useWriteOperation<
    DefaultBranchPreviewRow,
    DefaultBranchPreviewSnapshot
  >({
    kind: "change-default-branch",
    itemsOf: defaultBranchItems,
  })

  useEffect(() => {
    setBranchState(readStored(BRANCH_STORAGE_KEY))
  }, [])

  const setBranch = useCallback((value: string) => {
    setBranchState(value)
    writeStored(BRANCH_STORAGE_KEY, value)
  }, [])

  const buildPreview = () => {
    const trimmed = branch.trim()
    if (trimmed.length === 0) return

    operation.buildPreview({
      snapshot: { branch: trimmed, now: new Date() },
      readRow: (adapter, repository, defaultBranch) =>
        computeDefaultBranchPreviewRow(
          adapter,
          repository,
          defaultBranch,
          trimmed,
        ),
    })
  }

  if (connection === undefined) return { status: "connection-required" }
  if (selected === undefined) return { status: "namespace-required" }

  const { preview } = operation
  const { canExecute, executeNotice } = operation.executeGate(undefined)

  const canBuildPreview =
    preview.status !== "loading" &&
    operation.selection.blockedReason === undefined &&
    branch.trim().length > 0

  return {
    status: "ready",
    namespace: selected,
    branch,
    setBranch,
    canBuildPreview,
    buildPreview,
    preview,
    selection: operation.selection,
    targetCount: operation.targetCount,
    canExecute,
    execute: operation.execute,
    executeNotice,
    rowRunStatuses: operation.rowRunStatuses,
    runProgress: operation.runProgress,
    previousRun: operation.previousRun,
    exportHistory: operation.exportHistory,
  }
}
