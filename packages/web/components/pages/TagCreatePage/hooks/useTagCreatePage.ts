"use client"

import {
  computeTagPreviewRow,
  type DateFormat,
  type DateTimeFormat,
  isTagCreationTarget,
  type Namespace,
  type PatternResolution,
  type RepositoryRef,
  repositoryPath,
  resolvePattern,
  type Tag,
  type TagPreviewRow,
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

/**
 * 実行の進行状況に出す操作の名前。画面の見出しにも使う(同じ操作を2つの言葉で
 * 呼ばないようにするため)。
 */
export const TAG_CREATE_OPERATION_LABEL = writeOperationLabel("create-tag")

/** タグ名の決め方。パターンモードと個別入力モードは排他(`docs/glossary.md`「パターン」)。 */
export type TagNameMode = "pattern" | "individual"

export const TAG_NAME_MODE_OPTIONS: readonly TagNameMode[] = [
  "pattern",
  "individual",
]

// `features/connection` の `gbm:connection` と同じ流儀で、キー1つにまとめる。
// 記憶するのは「最後に使ったパターン」だけ(★によるプリセット保存は作らない、`docs/glossary.md`)。
const PATTERN_STORAGE_KEY = "gbm:tag-create-pattern"

function readStoredPattern(): string {
  try {
    return localStorage.getItem(PATTERN_STORAGE_KEY) ?? ""
  } catch {
    // プライベートウィンドウやサイトデータのブロックで localStorage に触れないことがある。
    // その場合も画面を壊さず空文字(未入力)として扱う。
    return ""
  }
}

function writeStoredPattern(pattern: string): void {
  try {
    localStorage.setItem(PATTERN_STORAGE_KEY, pattern)
  } catch {
    // 保存に失敗しても、このセッション中は入力値をそのまま使う
  }
}

/** プレビューを組み立てた時点の入力の控え。 */
interface TagPreviewSnapshot {
  /**
   * プレビューを組み立てたときの対象ブランチ。実行にはこの値を使い、入力欄の現在値は
   * 使わない(プレビューを作った後に入力欄を書き換えても、一覧に出ている内容の
   * とおりに作るため)。
   */
  ref: string
  /**
   * プレビューを組み立てた時点の日時。`{date}` / `{datetime}` の解決に使った値そのもの。
   * 次にプレビューを作り直すまでこの値を使い続ける
   * (`docs/requirements.md`「タグ作成 / 日時」)。
   */
  now: Date
  /** 組み立てた時点の個別入力の値。入力欄がこれと食い違う間は実行させない。 */
  individualSnapshot: Readonly<Record<string, string>>
}

/** プレビュー(一覧)の組み立て状態。 */
export type TagPreviewState = BulkReadState<
  BulkReadResult<TagPreviewRow, TagPreviewSnapshot>
>

export type TagCreatePageState =
  | { status: "connection-required" }
  | { status: "namespace-required" }
  | {
      status: "ready"
      namespace: Namespace
      ref: string
      setRef: (value: string) => void
      mode: TagNameMode
      setMode: (mode: TagNameMode) => void
      pattern: string
      setPattern: (value: string) => void
      dateFormat: DateFormat
      setDateFormat: (value: DateFormat) => void
      datetimeFormat: DateTimeFormat
      setDatetimeFormat: (value: DateTimeFormat) => void
      includeUnchanged: boolean
      setIncludeUnchanged: (value: boolean) => void
      /** 個別入力モードの値。キーは `repositoryPath()`。行き来してもここに保持され続ける。 */
      individualNames: Readonly<Record<string, string>>
      setIndividualName: (repository: RepositoryRef, value: string) => void
      canBuildPreview: boolean
      buildPreview: () => void
      preview: TagPreviewState
      /** 対象リポジトリの選択。プレビューを作れるかと、作ったあとの変更。 */
      selection: BulkReadSelection
      /** プレビューの判定(`isTagCreationTarget()`)で対象になった件数。 */
      targetCount: number
      canExecute: boolean
      /** 対象のリポジトリにタグを作る。プレビューで固定した名前をそのまま使う。 */
      execute: () => void
      /** 実行できない、または開始できなかった理由。ボタンが押せない理由の説明に使う。 */
      executeNotice: string | undefined
      /** 個別入力の値が、出ているプレビューにまだ反映されていない。 */
      individualNamesPending: boolean
      /** このプレビューから始めた実行の、行ごとの状態。キーは `repositoryPath()`。 */
      rowRunStatuses: RowRunStatuses
      /** このプレビューから始めた実行が走っている間だけ、その進み具合。 */
      runProgress: WriteRunSummary | undefined
      /** このタグ作成画面での、直近の実行の記録。 */
      previousRun: PreviousRunState
      /** 履歴(直近30日分すべて)を JSON ファイルとして端末に保存する。 */
      exportHistory: () => void
    }

// 実行の対象と、その1件ごとの入力。対象の絞り込みは `core` の `isTagCreationTarget()` に
// 任せ、プレビューの「対象」バッジと同じ判定を使う(判定の規則を web に書き直さない)。
function tagCreateItems(
  preview: BulkReadResult<TagPreviewRow, TagPreviewSnapshot>,
  includeUnchanged: boolean,
): WriteRunItem[] {
  const items: WriteRunItem[] = []
  for (const outcome of preview.report.outcomes) {
    if (outcome.status !== "fulfilled") continue
    const row = outcome.value
    if (!isTagCreationTarget(row.precheck, includeUnchanged)) continue
    // 対象になった行は名前が解決済み(`cannot-resolve-name` は対象から外れる)。
    // ここは型として `PatternResolution` を絞るためのガード。
    if (row.newTagResolution.status !== "resolved") continue
    items.push({
      repository: row.repository,
      input: {
        kind: "create-tag",
        ref: preview.ref,
        name: row.newTagResolution.value,
      },
    })
  }
  return items
}

export function useTagCreatePage(): TagCreatePageState {
  const { connection } = useConnection()
  const { selected } = useNamespace()

  const [ref, setRef] = useState("")
  const [mode, setModeState] = useState<TagNameMode>("pattern")
  // 初期値はサーバーと同じ空文字にしておき、マウント後に保存値へ合わせる
  // (`features/connection` の ConnectionProvider と同じくハイドレーション不一致を避けるため)。
  const [pattern, setPatternState] = useState("")
  const [dateFormat, setDateFormat] = useState<DateFormat>("YYYY-MM-DD")
  const [datetimeFormat, setDatetimeFormat] =
    useState<DateTimeFormat>("YYYY-MM-DD-HHmm")
  const [includeUnchanged, setIncludeUnchanged] = useState(false)
  // 個別入力モードの値。行き来しても保持し、画面を離れる(このコンポーネントが
  // アンマウントされる)まで消さない。
  const [individualNames, setIndividualNames] = useState<
    Readonly<Record<string, string>>
  >({})

  const operation = useWriteOperation<TagPreviewRow, TagPreviewSnapshot>({
    kind: "create-tag",
    itemsOf: (preview) => tagCreateItems(preview, includeUnchanged),
  })
  const { discardPreview } = operation

  useEffect(() => {
    setPatternState(readStoredPattern())
  }, [])

  // 名前の決め方を変えたら、出ているプレビューの名前は別の決め方で解決したものになる。
  // そのまま実行させないよう、プレビューごと捨てる。
  const setMode = useCallback(
    (value: TagNameMode) => {
      if (value === mode) return
      setModeState(value)
      discardPreview()
    },
    [mode, discardPreview],
  )

  const setPattern = useCallback((value: string) => {
    setPatternState(value)
    writeStoredPattern(value)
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
    const trimmedRef = ref.trim()
    if (trimmedRef.length === 0) return
    if (mode === "pattern" && pattern.trim().length === 0) return

    // 一覧にプレビューを出す時点の日時をここで1回だけ作る。以降このプレビューが
    // 画面に出続ける間はこの値を使い続け、作り直したときだけ新しい値になる。
    const now = new Date()

    // 個別入力の値は、このプレビューを組み立てる時点のものをスナップショットとして使う。
    // 以降に入力欄を編集しても、次に「プレビューを作成」を押すまでは一覧に反映しない
    // (日時をプレビュー時点で固定するのと同じ考え方)。
    const individualSnapshot = individualNames

    const resolveName = (
      repository: RepositoryRef,
      existingTags: readonly Tag[],
    ): PatternResolution =>
      mode === "pattern"
        ? resolvePattern(pattern, repository, existingTags, now, {
            date: dateFormat,
            datetime: datetimeFormat,
          })
        : resolveIndividualName(
            individualSnapshot[repositoryPath(repository)] ?? "",
            "タグ名が未入力です",
          )

    operation.buildPreview({
      snapshot: { ref: trimmedRef, now, individualSnapshot },
      readRow: (adapter, repository) =>
        computeTagPreviewRow(adapter, repository, trimmedRef, resolveName),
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
      ? "入力したタグ名がまだ事前チェックに反映されていません。「プレビューを作成」で反映してください。"
      : undefined,
  )

  const canBuildPreview =
    preview.status !== "loading" &&
    operation.selection.blockedReason === undefined &&
    ref.trim().length > 0 &&
    (mode === "individual" || pattern.trim().length > 0)

  return {
    status: "ready",
    namespace: selected,
    ref,
    setRef,
    mode,
    setMode,
    pattern,
    setPattern,
    dateFormat,
    setDateFormat,
    datetimeFormat,
    setDatetimeFormat,
    includeUnchanged,
    setIncludeUnchanged,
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
