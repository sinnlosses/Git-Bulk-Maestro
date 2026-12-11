"use client"

import {
  type BranchPreviewRow,
  computeBranchPreviewRow,
  type DateFormat,
  type DateTimeFormat,
  isBranchCreationTarget,
  type Namespace,
  type PatternResolution,
  type RepositoryRef,
  repositoryPath,
  resolveBranchPattern,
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
import {
  hasPendingIndividualNames,
  resolveIndividualName,
} from "../../../../lib/individualNames"

/** 実行の進行状況に出す操作の名前。画面の見出しにも使う。 */
export const BRANCH_CREATE_OPERATION_LABEL =
  writeOperationLabel("create-branch")

/** ブランチ名の決め方。パターンモードと個別入力モードは排他(タグ作成と同じ)。 */
export type BranchNameMode = "pattern" | "individual"

export const BRANCH_NAME_MODE_OPTIONS: readonly BranchNameMode[] = [
  "pattern",
  "individual",
]

// 記憶するのは「最後に使ったパターン」と「最後に使った元ブランチ」だけ(プリセット保存は作らない)。
const PATTERN_STORAGE_KEY = "gbm:branch-create-pattern"
const SOURCE_STORAGE_KEY = "gbm:branch-create-source"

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

/** プレビューを組み立てた時点の入力の控え。 */
interface BranchPreviewSnapshot {
  /** プレビューを組み立てたときの元ブランチ。実行にはこの値を使い、入力欄の現在値は使わない。 */
  source: string
  /** プレビューを組み立てた時点の日時。作り直すまで `{date}` などにこの値を使う。 */
  now: Date
  /** 組み立てた時点の個別入力の値。入力欄がこれと食い違う間は実行させない。 */
  individualSnapshot: Readonly<Record<string, string>>
}

/** プレビュー(一覧)の組み立て状態。 */
export type BranchPreviewState = BulkReadState<
  BulkReadResult<BranchPreviewRow, BranchPreviewSnapshot>
>

export type BranchCreatePageState =
  | { status: "connection-required" }
  | { status: "namespace-required" }
  | {
      status: "ready"
      namespace: Namespace
      source: string
      setSource: (value: string) => void
      mode: BranchNameMode
      setMode: (mode: BranchNameMode) => void
      pattern: string
      setPattern: (value: string) => void
      dateFormat: DateFormat
      setDateFormat: (value: DateFormat) => void
      datetimeFormat: DateTimeFormat
      setDatetimeFormat: (value: DateTimeFormat) => void
      /** 個別入力モードの値。キーは `repositoryPath()`。行き来してもここに保持され続ける。 */
      individualNames: Readonly<Record<string, string>>
      setIndividualName: (repository: RepositoryRef, value: string) => void
      canBuildPreview: boolean
      buildPreview: () => void
      preview: BranchPreviewState
      /** 対象リポジトリの選択。プレビューを作れるかと、作ったあとの変更。 */
      selection: BulkReadSelection
      targetCount: number
      canExecute: boolean
      execute: () => void
      executeNotice: string | undefined
      /** 個別入力の値が、出ているプレビューにまだ反映されていない。 */
      individualNamesPending: boolean
      /** このプレビューから始めた実行の、行ごとの状態。キーは `repositoryPath()`。 */
      rowRunStatuses: RowRunStatuses
      /** このプレビューから始めた実行が走っている間だけ、その進み具合。 */
      runProgress: WriteRunSummary | undefined
      previousRun: PreviousRunState
      exportHistory: () => void
    }

// 実行の対象と、その1件ごとの入力。対象の絞り込みは `core` の `isBranchCreationTarget()` に
// 任せる。ブランチ名はプレビューで解決した値をそのまま持たせ、実行時に作り直さない。
function branchCreateItems(
  preview: BulkReadResult<BranchPreviewRow, BranchPreviewSnapshot>,
): WriteRunItem[] {
  const items: WriteRunItem[] = []
  for (const outcome of preview.report.outcomes) {
    if (outcome.status !== "fulfilled") continue
    const row = outcome.value
    if (!isBranchCreationTarget(row.precheck)) continue
    if (row.newBranchResolution.status !== "resolved") continue
    items.push({
      repository: row.repository,
      input: {
        kind: "create-branch",
        source: preview.source,
        name: row.newBranchResolution.value,
      },
    })
  }
  return items
}

export function useBranchCreatePage(): BranchCreatePageState {
  const { connection } = useConnection()
  const { selected } = useNamespace()

  // 初期値はサーバーと同じ空文字にしておき、マウント後に保存値へ合わせる(ハイドレーション不一致を避ける)。
  const [source, setSourceState] = useState("")
  const [mode, setModeState] = useState<BranchNameMode>("pattern")
  const [pattern, setPatternState] = useState("")
  const [dateFormat, setDateFormat] = useState<DateFormat>("YYYY-MM-DD")
  const [datetimeFormat, setDatetimeFormat] =
    useState<DateTimeFormat>("YYYY-MM-DD-HHmm")
  const [individualNames, setIndividualNames] = useState<
    Readonly<Record<string, string>>
  >({})

  const operation = useWriteOperation<BranchPreviewRow, BranchPreviewSnapshot>({
    kind: "create-branch",
    itemsOf: branchCreateItems,
  })
  const { discardPreview } = operation

  useEffect(() => {
    setPatternState(readStored(PATTERN_STORAGE_KEY))
    setSourceState(readStored(SOURCE_STORAGE_KEY))
  }, [])

  // 名前の決め方を変えたら、出ているプレビューの名前は別の決め方で解決したものになる。
  // そのまま実行させないよう、プレビューごと捨てる。
  const setMode = useCallback(
    (value: BranchNameMode) => {
      if (value === mode) return
      setModeState(value)
      discardPreview()
    },
    [mode, discardPreview],
  )

  const setPattern = useCallback((value: string) => {
    setPatternState(value)
    writeStored(PATTERN_STORAGE_KEY, value)
  }, [])

  const setSource = useCallback((value: string) => {
    setSourceState(value)
    writeStored(SOURCE_STORAGE_KEY, value)
  }, [])

  const setIndividualName = useCallback(
    (repository: RepositoryRef, value: string) => {
      setIndividualNames((prev) => ({
        ...prev,
        [repositoryPath(repository)]: value,
      }))
    },
    [],
  )

  const buildPreview = () => {
    const trimmedSource = source.trim()
    if (trimmedSource.length === 0) return
    if (mode === "pattern" && pattern.trim().length === 0) return

    // プレビューを出す時点の日時をここで1回だけ作り、作り直すまで使い続ける。
    const now = new Date()
    const individualSnapshot = individualNames

    const resolveName = (repository: RepositoryRef): PatternResolution =>
      mode === "pattern"
        ? resolveBranchPattern(pattern, repository, now, {
            date: dateFormat,
            datetime: datetimeFormat,
          })
        : resolveIndividualName(
            individualSnapshot[repositoryPath(repository)] ?? "",
            "ブランチ名が未入力です",
          )

    operation.buildPreview({
      snapshot: { source: trimmedSource, now, individualSnapshot },
      readRow: (adapter, repository) =>
        computeBranchPreviewRow(
          adapter,
          repository,
          trimmedSource,
          resolveName(repository),
        ),
    })
  }

  if (connection === undefined) return { status: "connection-required" }
  if (selected === undefined) return { status: "namespace-required" }

  const { preview } = operation
  const individualNamesPending =
    mode === "individual" &&
    preview.status === "ready" &&
    hasPendingIndividualNames(
      preview.report.outcomes.map((outcome) => outcome.repository),
      individualNames,
      preview.individualSnapshot,
    )
  const { canExecute, executeNotice } = operation.executeGate(
    individualNamesPending
      ? "入力したブランチ名がまだ事前チェックに反映されていません。「プレビューを作成」で反映してください。"
      : undefined,
  )

  const canBuildPreview =
    preview.status !== "loading" &&
    operation.selection.blockedReason === undefined &&
    source.trim().length > 0 &&
    (mode === "individual" || pattern.trim().length > 0)

  return {
    status: "ready",
    namespace: selected,
    source,
    setSource,
    mode,
    setMode,
    pattern,
    setPattern,
    dateFormat,
    setDateFormat,
    datetimeFormat,
    setDatetimeFormat,
    individualNames,
    setIndividualName,
    canBuildPreview,
    buildPreview,
    preview,
    selection: operation.selection,
    targetCount: operation.targetCount,
    canExecute,
    execute: operation.execute,
    executeNotice,
    individualNamesPending,
    rowRunStatuses: operation.rowRunStatuses,
    runProgress: operation.runProgress,
    previousRun: operation.previousRun,
    exportHistory: operation.exportHistory,
  }
}
