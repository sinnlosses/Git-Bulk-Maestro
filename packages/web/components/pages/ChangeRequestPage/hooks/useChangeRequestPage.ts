"use client"

import {
  type ChangeRequestPreviewRow,
  computeChangeRequestPreviewRow,
  isChangeRequestTarget,
  type Namespace,
  writeOperationLabel,
} from "@git-conductor/core"
import { useState } from "react"
import type {
  BulkReadResult,
  BulkReadSelection,
  BulkReadState,
} from "../../../../features/bulkRead"
import { useConnection } from "../../../../features/connection"
import {
  type CurrentList,
  useCurrentList,
} from "../../../../features/currentState"
import type {
  RowRunStatuses,
  WriteRunItem,
  WriteRunSummary,
} from "../../../../features/execution"
import { useNamespace } from "../../../../features/namespace"
import {
  type PreviousRunState,
  useLastInput,
  useWriteOperation,
} from "../../../../features/writeOperation"
import { displayNavLabel, navItemOf } from "../../../../lib/navGroups"

/** 実行の進行状況に出す操作の名前。プラットフォームの語を含まない中立の名前。 */
export const CHANGE_REQUEST_OPERATION_LABEL = writeOperationLabel(
  "create-change-request",
)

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
      /** プレビュー前に出す現状の一覧。リポジトリ一覧が届くまでは `undefined`。 */
      currentList: CurrentList | undefined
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

  // 記憶するのは「最後に使った入力」だけ(説明と下書きは毎回入れ直す。プリセット保存は作らない)。
  const [source, setSource] = useLastInput("changeRequestSource")
  const [target, setTarget] = useLastInput("changeRequestTarget")
  const [title, setTitle] = useLastInput("changeRequestTitle")
  const [description, setDescription] = useState("")
  const [draft, setDraft] = useState(false)

  const operation = useWriteOperation<
    ChangeRequestPreviewRow,
    ChangeRequestPreviewSnapshot
  >({
    kind: "create-change-request",
    itemsOf: changeRequestItems,
  })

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

  const currentList = useCurrentList({ withExtras: false })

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
    currentList,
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
