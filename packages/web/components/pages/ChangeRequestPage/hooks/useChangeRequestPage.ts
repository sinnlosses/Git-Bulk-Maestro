"use client"

import {
  type ChangeRequestPreviewRow,
  computeChangeRequestPreviewRow,
  isChangeRequestTarget,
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
import { displayNavLabel, navItemOf } from "../../../../lib/navGroups"

/** 実行の進行状況に出す操作の名前。プラットフォームの語を含まない中立の名前。 */
export const CHANGE_REQUEST_OPERATION_LABEL = writeOperationLabel(
  "create-change-request",
)

// 記憶するのは「最後に使った入力」だけ(説明と下書きは毎回入れ直す。プリセット保存は作らない)。
const SOURCE_STORAGE_KEY = "gbm:change-request-source"
const TARGET_STORAGE_KEY = "gbm:change-request-target"
const TITLE_STORAGE_KEY = "gbm:change-request-title"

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
interface ChangeRequestPreviewSnapshot {
  source: string
  /** 入力のまま。空なら各リポジトリのデフォルトブランチ。 */
  target: string
  description: string
  draft: boolean
  /** プレビューを組み立てた時点の日時。作り直すまで `{date}` などにこの値を使う。 */
  now: Date
}

export type ChangeRequestPreviewState = BulkReadState<
  BulkReadResult<ChangeRequestPreviewRow, ChangeRequestPreviewSnapshot>
>

export type ChangeRequestPageState =
  | { status: "connection-required" }
  | { status: "namespace-required" }
  | {
      status: "ready"
      namespace: Namespace
      /** 画面の見出し。接続中のプラットフォームの語(プルリクエスト・MR)で出す。 */
      heading: string
      source: string
      setSource: (value: string) => void
      target: string
      setTarget: (value: string) => void
      title: string
      setTitle: (value: string) => void
      description: string
      setDescription: (value: string) => void
      draft: boolean
      setDraft: (value: boolean) => void
      canBuildPreview: boolean
      buildPreview: () => void
      preview: ChangeRequestPreviewState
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

// 実行の対象と、その1件ごとの入力。対象の絞り込みは `core` の `isChangeRequestTarget()` に
// 任せる。タイトルとターゲットはプレビューで解決した値をそのまま持たせ、実行時に作り直さない。
function changeRequestItems(
  preview: BulkReadResult<
    ChangeRequestPreviewRow,
    ChangeRequestPreviewSnapshot
  >,
): WriteRunItem[] {
  const items: WriteRunItem[] = []
  for (const outcome of preview.report.outcomes) {
    if (outcome.status !== "fulfilled") continue
    const row = outcome.value
    if (!isChangeRequestTarget(row.precheck)) continue
    if (row.titleResolution.status !== "resolved") continue
    items.push({
      repository: row.repository,
      input: {
        kind: "create-change-request",
        source: row.source,
        target: row.target,
        title: row.titleResolution.value,
        description: preview.description,
        draft: preview.draft,
      },
    })
  }
  return items
}

export function useChangeRequestPage(): ChangeRequestPageState {
  const { connection } = useConnection()
  const { selected } = useNamespace()

  // 初期値はサーバーと同じ空文字にしておき、マウント後に保存値へ合わせる(ハイドレーション不一致を避ける)。
  const [source, setSourceState] = useState("")
  const [target, setTargetState] = useState("")
  const [title, setTitleState] = useState("")
  const [description, setDescription] = useState("")
  const [draft, setDraft] = useState(false)

  const operation = useWriteOperation<
    ChangeRequestPreviewRow,
    ChangeRequestPreviewSnapshot
  >({
    kind: "create-change-request",
    itemsOf: changeRequestItems,
  })

  useEffect(() => {
    setSourceState(readStored(SOURCE_STORAGE_KEY))
    setTargetState(readStored(TARGET_STORAGE_KEY))
    setTitleState(readStored(TITLE_STORAGE_KEY))
  }, [])

  const setSource = useCallback((value: string) => {
    setSourceState(value)
    writeStored(SOURCE_STORAGE_KEY, value)
  }, [])

  const setTarget = useCallback((value: string) => {
    setTargetState(value)
    writeStored(TARGET_STORAGE_KEY, value)
  }, [])

  const setTitle = useCallback((value: string) => {
    setTitleState(value)
    writeStored(TITLE_STORAGE_KEY, value)
  }, [])

  const buildPreview = () => {
    const trimmedSource = source.trim()
    if (trimmedSource.length === 0 || title.trim().length === 0) return

    // プレビューを出す時点の日時をここで1回だけ作り、作り直すまで使い続ける。
    const now = new Date()
    const trimmedTarget = target.trim()

    operation.buildPreview({
      snapshot: {
        source: trimmedSource,
        target: trimmedTarget,
        description,
        draft,
        now,
      },
      readRow: (adapter, repository, defaultBranch) =>
        computeChangeRequestPreviewRow(adapter, repository, defaultBranch, {
          source: trimmedSource,
          target: trimmedTarget,
          titlePattern: title,
          now,
        }),
    })
  }

  if (connection === undefined) return { status: "connection-required" }
  if (selected === undefined) return { status: "namespace-required" }

  const { preview } = operation
  const { canExecute, executeNotice } = operation.executeGate(undefined)

  const canBuildPreview =
    preview.status !== "loading" &&
    operation.selection.blockedReason === undefined &&
    source.trim().length > 0 &&
    title.trim().length > 0

  return {
    status: "ready",
    namespace: selected,
    heading: displayNavLabel(navItemOf("change-request"), connection.kind),
    source,
    setSource,
    target,
    setTarget,
    title,
    setTitle,
    description,
    setDescription,
    draft,
    setDraft,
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
