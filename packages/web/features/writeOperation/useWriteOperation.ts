"use client"

import {
  type WriteOperationKind,
  writeOperationLabel,
} from "@git-bulk-maestro/core"
import { useCallback, useEffect, useState } from "react"
import {
  type BulkReadRequest,
  type BulkReadResult,
  type BulkReadSelection,
  type BulkReadState,
  useBulkRead,
} from "../bulkRead"
import {
  describeWriteRunRejection,
  downloadWriteRunHistory,
  latestMatchingEntry,
  mergeRowRunStatuses,
  type RowRunStatuses,
  readWriteRunHistory,
  summarizeRun,
  useExecution,
  type WriteRunItem,
  type WriteRunSummary,
} from "../execution"
import { type PreviousRunState, toPreviousRunState } from "./previousRun"

export interface WriteOperationOptions<Row, Snapshot extends object> {
  kind: WriteOperationKind
  /**
   * 出ているプレビューから、実行の対象と1件ごとの入力を組み立てる。対象の判定は `core` の
   * 事前チェックの規則に任せ、名前はプレビューで解決した値をそのまま持たせる(実行時に
   * 作り直すと `{datetime}` が動いて別の名前になるため)。
   */
  itemsOf: (preview: BulkReadResult<Row, Snapshot>) => WriteRunItem[]
}

export interface WriteOperation<Row, Snapshot extends object> {
  /** 操作の名前(画面の見出し・進行状況・履歴の操作名)。 */
  label: string
  preview: BulkReadState<BulkReadResult<Row, Snapshot>>
  /** 対象リポジトリの選択。プレビューを作れるかと、作ったあとの変更。 */
  selection: BulkReadSelection
  buildPreview: (request: BulkReadRequest<Row, Snapshot>) => void
  /** 出ているプレビューを捨てる。入力の決め方を変えたときに使う。 */
  discardPreview: () => void
  /** プレビューの事前チェックで対象になった件数。 */
  targetCount: number
  /**
   * 実行できるかと、できない理由。`pendingNotice` は使う側の入力がまだプレビューに
   * 反映されていない理由で、あれば実行させない。
   */
  executeGate: (pendingNotice: string | undefined) => {
    canExecute: boolean
    executeNotice: string | undefined
  }
  execute: () => void
  /** このプレビューから始めた実行の、行ごとの状態。キーは `repositoryPath()`。 */
  rowRunStatuses: RowRunStatuses
  /** このプレビューから始めた実行が走っている間だけ、その進み具合。 */
  runProgress: WriteRunSummary | undefined
  /** この操作の、直近の実行の記録。 */
  previousRun: PreviousRunState
  /** 履歴(直近30日分すべて)を JSON ファイルとして端末に保存する。 */
  exportHistory: () => void
}

const EXECUTED_NOTICE =
  "このプレビューでは実行済みです。もう一度実行するにはプレビューを作り直してください。"
const STALE_SELECTION_NOTICE =
  "選択の変更がプレビューに反映されていません。作り直してから実行してください。"

/**
 * 書き込み操作の画面に共通の状態。読み取りの土台(`useBulkRead`)の上に、実行の開始・
 * 行ごとの実行状態・前回の実行・履歴の書き出しを重ねる。
 */
export function useWriteOperation<Row, Snapshot extends object>(
  options: WriteOperationOptions<Row, Snapshot>,
): WriteOperation<Row, Snapshot> {
  const label = writeOperationLabel(options.kind)
  const { state: execution, startWriteRun } = useExecution()

  // 今出ているプレビューで実行を開始したか。同じプレビューから2回実行すると、1回目で
  // 作ったものと同名になって全件失敗するため、作り直すまで実行できないようにする。
  const [executedPreview, setExecutedPreview] = useState(false)
  const [rowRunStatuses, setRowRunStatuses] = useState<RowRunStatuses>({})
  // 実行を開始できなかった理由(別の書き込みが走っている、など)。
  const [startRejection, setStartRejection] = useState<string | undefined>(
    undefined,
  )
  // 初期値はサーバーと同じ「記録なし」にしておき、マウント後に `localStorage` の履歴へ合わせる
  // (`features/connection` の ConnectionProvider と同じくハイドレーション不一致を避けるため)。
  const [previousRun, setPreviousRun] = useState<PreviousRunState>({
    status: "none",
  })

  const resetRun = useCallback(() => {
    setExecutedPreview(false)
    setRowRunStatuses({})
    setStartRejection(undefined)
  }, [])

  const read = useBulkRead<Row, Snapshot>(resetRun)

  // マウント時と、実行が終わった直後に「前回の実行」を読み直す。`execution.status` が
  // "finished" になった時点で `appendWriteRunHistory()`(`features/execution`)がすでに
  // 書き込みを終えているので、そのタイミングで読めば最新の記録が拾える。
  // biome-ignore lint/correctness/useExhaustiveDependencies: 値は使わず、変更をトリガーに使う
  useEffect(() => {
    setPreviousRun(
      toPreviousRunState(latestMatchingEntry(readWriteRunHistory(), label)),
    )
  }, [execution.status, label])

  // このプレビューから始めた実行(と、その失敗分のみの再実行)だけを行に重ねる。
  // 実行の結果パネルを閉じても、行の状態はプレビューを作り直すまで残す。
  useEffect(() => {
    if (!executedPreview || execution.status === "idle") return
    if (execution.run.operationLabel !== label) return
    const { run } = execution
    setRowRunStatuses((prev) => mergeRowRunStatuses(prev, run))
  }, [execution, executedPreview, label])

  const items = read.state.status === "ready" ? options.itemsOf(read.state) : []

  const execute = () => {
    // 確認が要る操作は、確認のあとで始まる。そのときも同じ印を付けるため、始まったときの
    // 処理を `onStarted` として渡す。
    const markStarted = () => {
      setExecutedPreview(true)
      setStartRejection(undefined)
    }
    const result = startWriteRun({
      operationLabel: label,
      items,
      onStarted: markStarted,
    })
    if (result.status === "started") {
      markStarted()
      return
    }
    if (result.status === "confirmation-required") return
    setStartRejection(describeWriteRunRejection(result))
  }

  // 対象はこの操作の直近の記録だけではなく、履歴(直近30日分すべて)。
  const exportHistory = useCallback(() => {
    downloadWriteRunHistory(readWriteRunHistory())
  }, [])

  const runProgress =
    executedPreview &&
    execution.status === "running" &&
    execution.run.operationLabel === label
      ? summarizeRun(execution.run)
      : undefined

  // 他の書き込み操作が走っている間は押せない。理由は `executeNotice` に出す
  // (押せないボタンだけを見せると、何を待てばよいのか画面から分からないため)。
  const executeGate = (pendingNotice: string | undefined) => ({
    canExecute:
      read.state.status === "ready" &&
      items.length > 0 &&
      !executedPreview &&
      read.selection.change === undefined &&
      pendingNotice === undefined &&
      execution.status !== "running",
    executeNotice:
      startRejection ??
      (executedPreview
        ? EXECUTED_NOTICE
        : read.selection.change !== undefined
          ? STALE_SELECTION_NOTICE
          : (pendingNotice ??
            (execution.status === "running"
              ? describeWriteRunRejection({
                  status: "blocked",
                  runningOperationLabel: execution.run.operationLabel,
                })
              : undefined))),
  })

  return {
    label,
    preview: read.state,
    selection: read.selection,
    buildPreview: read.start,
    discardPreview: read.discard,
    targetCount: items.length,
    executeGate,
    execute,
    rowRunStatuses,
    runProgress,
    previousRun,
    exportHistory,
  }
}
