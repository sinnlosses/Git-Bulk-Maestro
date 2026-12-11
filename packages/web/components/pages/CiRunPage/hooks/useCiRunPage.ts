"use client"

import {
  type CiInput,
  type CiPreviewRow,
  type CiWorkflowRequirement,
  ciRunLabel,
  ciWorkflowRequirement,
  computeCiPreviewRow,
  isCiTarget,
  type Namespace,
  writeOperationLabel,
} from "@git-bulk-maestro/core"
import { useCallback, useEffect, useRef, useState } from "react"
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
export const CI_RUN_OPERATION_LABEL = writeOperationLabel("run-ci")

// 記憶するのは「最後に使ったブランチとワークフロー」だけ(CiInput は毎回入れ直す)。
const BRANCH_STORAGE_KEY = "gbm:ci-branch"
const WORKFLOW_STORAGE_KEY = "gbm:ci-workflow"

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

/** 入力欄の CiInput の1行。`id` は行の追加・削除で入力欄を取り違えないための印。 */
export interface CiInputRow {
  id: number
  key: string
  value: string
}

/** プレビューを組み立てた時点の入力の控え。実行にはこの値を使い、入力欄の現在値は使わない。 */
interface CiRunPreviewSnapshot {
  /** 入力のまま。空なら各リポジトリのデフォルトブランチ。 */
  branch: string
  /** ワークフローの入力が要らないプラットフォームでは `undefined`。 */
  workflow: string | undefined
  inputs: readonly CiInput[]
  /** プレビューを組み立てた時点の日時。「HH:MM 時点で固定」に出す。 */
  now: Date
}

export type CiRunPreviewState = BulkReadState<
  BulkReadResult<CiPreviewRow, CiRunPreviewSnapshot>
>

export type CiRunPageState =
  | { status: "connection-required" }
  | { status: "namespace-required" }
  | {
      status: "ready"
      namespace: Namespace
      /** 接続中のプラットフォームでの CiRun の呼び名(列の見出しに使う)。 */
      ciRunTerm: string
      workflowRequirement: CiWorkflowRequirement
      branch: string
      setBranch: (value: string) => void
      workflow: string
      setWorkflow: (value: string) => void
      inputRows: readonly CiInputRow[]
      addInputRow: () => void
      updateInputRow: (id: number, change: Partial<CiInput>) => void
      removeInputRow: (id: number) => void
      /** キーが空で値がある行があるとき、その旨。 */
      inputError: string | undefined
      canBuildPreview: boolean
      buildPreview: () => void
      preview: CiRunPreviewState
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

// 対象の絞り込みは `core` の `isCiTarget()` に任せる。ブランチ・ワークフロー・CiInput は
// プレビューで固定した値を持たせ、実行時に入力欄から取り直さない。
function ciRunItems(
  preview: BulkReadResult<CiPreviewRow, CiRunPreviewSnapshot>,
): WriteRunItem[] {
  const items: WriteRunItem[] = []
  for (const outcome of preview.report.outcomes) {
    if (outcome.status !== "fulfilled") continue
    const row = outcome.value
    if (!isCiTarget(row.precheck)) continue
    items.push({
      repository: row.repository,
      input: {
        kind: "run-ci",
        ref: row.branch,
        workflow: preview.workflow,
        inputs: preview.inputs,
      },
    })
  }
  return items
}

/**
 * 入力欄の行を CiInput にする。キーも値も空の行は捨て、同じキーは後の行を採る。
 * キーが空で値がある行は決められないので `undefined`。
 */
function toCiInputs(rows: readonly CiInputRow[]): CiInput[] | undefined {
  const byKey = new Map<string, string>()
  for (const row of rows) {
    const key = row.key.trim()
    if (key === "") {
      if (row.value !== "") return undefined
      continue
    }
    byKey.set(key, row.value)
  }
  return [...byKey].map(([key, value]) => ({ key, value }))
}

export function useCiRunPage(): CiRunPageState {
  const { connection } = useConnection()
  const { selected } = useNamespace()

  // 初期値はサーバーと同じ空文字にしておき、マウント後に保存値へ合わせる(ハイドレーション不一致を避ける)。
  const [branch, setBranchState] = useState("")
  const [workflow, setWorkflowState] = useState("")
  const [inputRows, setInputRows] = useState<readonly CiInputRow[]>([])
  const nextRowId = useRef(1)

  const operation = useWriteOperation<CiPreviewRow, CiRunPreviewSnapshot>({
    kind: "run-ci",
    itemsOf: ciRunItems,
  })

  useEffect(() => {
    setBranchState(readStored(BRANCH_STORAGE_KEY))
    setWorkflowState(readStored(WORKFLOW_STORAGE_KEY))
  }, [])

  const setBranch = useCallback((value: string) => {
    setBranchState(value)
    writeStored(BRANCH_STORAGE_KEY, value)
  }, [])

  const setWorkflow = useCallback((value: string) => {
    setWorkflowState(value)
    writeStored(WORKFLOW_STORAGE_KEY, value)
  }, [])

  const addInputRow = useCallback(() => {
    const id = nextRowId.current
    nextRowId.current += 1
    setInputRows((rows) => [...rows, { id, key: "", value: "" }])
  }, [])

  const updateInputRow = useCallback((id: number, change: Partial<CiInput>) => {
    setInputRows((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...change } : row)),
    )
  }, [])

  const removeInputRow = useCallback((id: number) => {
    setInputRows((rows) => rows.filter((row) => row.id !== id))
  }, [])

  if (connection === undefined) return { status: "connection-required" }
  if (selected === undefined) return { status: "namespace-required" }

  const workflowRequirement = ciWorkflowRequirement(connection.kind)
  const trimmedBranch = branch.trim()
  const trimmedWorkflow = workflow.trim()
  const inputs = toCiInputs(inputRows)
  const workflowMissing =
    workflowRequirement === "required" && trimmedWorkflow === ""

  const buildPreview = () => {
    if (inputs === undefined || workflowMissing) return

    const snapshotWorkflow =
      workflowRequirement === "required" ? trimmedWorkflow : undefined
    operation.buildPreview({
      snapshot: {
        branch: trimmedBranch,
        workflow: snapshotWorkflow,
        inputs,
        now: new Date(),
      },
      readRow: (adapter, repository, defaultBranch) =>
        computeCiPreviewRow(adapter, repository, {
          branch: trimmedBranch === "" ? defaultBranch : trimmedBranch,
          workflow: snapshotWorkflow,
          workflowRequirement,
        }),
    })
  }

  const { preview } = operation
  const { canExecute, executeNotice } = operation.executeGate(undefined)

  const canBuildPreview =
    preview.status !== "loading" &&
    operation.selection.blockedReason === undefined &&
    inputs !== undefined &&
    !workflowMissing

  return {
    status: "ready",
    namespace: selected,
    ciRunTerm: ciRunLabel(connection.kind),
    workflowRequirement,
    branch,
    setBranch,
    workflow,
    setWorkflow,
    inputRows,
    addInputRow,
    updateInputRow,
    removeInputRow,
    inputError:
      inputs === undefined
        ? "キーが空の行があります。キーを入力するか、行を削除してください"
        : undefined,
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
