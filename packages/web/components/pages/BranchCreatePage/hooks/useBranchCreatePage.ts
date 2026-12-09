"use client"

import {
  type BranchPreviewRow,
  type BulkReport,
  ConnectionError,
  computeBranchPreviewRow,
  createPlatformAdapter,
  type DateFormat,
  type DateTimeFormat,
  isBranchCreationTarget,
  type Namespace,
  type PatternResolution,
  type RepositoryRef,
  repositoryPath,
  resolveBranchPattern,
  runBulk,
} from "@git-bulk-maestro/core"
import { useCallback, useEffect, useRef, useState } from "react"
import { useConnection } from "../../../../features/connection"
import {
  describeWriteRunRejection,
  downloadWriteRunHistory,
  latestMatchingEntry,
  mergeRowRunStatuses,
  type RowRunStatuses,
  readWriteRunHistory,
  summarizeRun,
  useExecution,
  type WriteRunHistoryEntry,
  type WriteRunItem,
  type WriteRunSummary,
} from "../../../../features/execution"
import { useNamespace } from "../../../../features/namespace"
import { hasPendingIndividualNames } from "../../../../lib/individualNames"

/** 実行の進行状況に出す操作の名前。画面の見出しにも使う。 */
export const BRANCH_CREATE_OPERATION_LABEL = "ブランチ作成"

/** ブランチ名の決め方。パターンモードと個別入力モードは排他(タグ作成と同じ)。 */
export type BranchNameMode = "pattern" | "individual"

export const BRANCH_NAME_MODE_OPTIONS: readonly BranchNameMode[] = [
  "pattern",
  "individual",
]

export const DATE_FORMAT_OPTIONS: readonly DateFormat[] = [
  "YYYY-MM-DD",
  "YYYYMMDD",
  "YY.MM.DD",
]

export const DATETIME_FORMAT_OPTIONS: readonly DateTimeFormat[] = [
  "YYYY-MM-DD-HHmm",
  "YYYYMMDD-HHmm",
]

// `<select>` の `onChange` は素の `string` しかくれないため、一覧に含まれるかを確かめてから使う。
export function isDateFormat(value: string): value is DateFormat {
  return DATE_FORMAT_OPTIONS.some((option) => option === value)
}

export function isDateTimeFormat(value: string): value is DateTimeFormat {
  return DATETIME_FORMAT_OPTIONS.some((option) => option === value)
}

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

/** プレビュー(一覧)の組み立て状態。 */
export type BranchPreviewState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "empty" }
  | {
      status: "ready"
      /** プレビューを組み立てたときの元ブランチ。実行にはこの値を使い、入力欄の現在値は使わない。 */
      source: string
      /** プレビューを組み立てた時点の日時。作り直すまで `{date}` などにこの値を使う。 */
      now: Date
      /** 組み立てた時点の個別入力の値。入力欄がこれと食い違う間は実行させない。 */
      individualSnapshot: Readonly<Record<string, string>>
      report: BulkReport<BranchPreviewRow>
    }

/** 「前回の実行」の一覧に出す、リポジトリ1件分の行。 */
export interface PreviousRunResultRow {
  repository: string
  succeeded: boolean
  reason: string | undefined
  artifactName: string | undefined
  artifactUrl: string | undefined
}

export type PreviousRunState =
  | { status: "none" }
  | {
      status: "available"
      startedAt: Date
      targetCount: number
      succeededCount: number
      failedCount: number
      rows: readonly PreviousRunResultRow[]
    }

function toPreviousRunState(
  entry: WriteRunHistoryEntry | undefined,
): PreviousRunState {
  if (entry === undefined) return { status: "none" }
  return {
    status: "available",
    startedAt: new Date(entry.startedAt),
    targetCount: entry.targetCount,
    succeededCount: entry.succeededCount,
    failedCount: entry.failedCount,
    rows: entry.results.map((result) => ({
      repository: repositoryPath(result.repository),
      succeeded: result.succeeded,
      reason: result.reason,
      artifactName: result.artifact?.name,
      artifactUrl: result.artifact?.url,
    })),
  }
}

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

function resolveIndividualName(raw: string): PatternResolution {
  const trimmed = raw.trim()
  return trimmed.length > 0
    ? { status: "resolved", value: trimmed }
    : { status: "unresolved", reason: "ブランチ名が未入力です" }
}

// 実行の対象と、その1件ごとの入力。対象の絞り込みは `core` の `isBranchCreationTarget()` に
// 任せる。ブランチ名はプレビューで解決した値をそのまま持たせ、実行時に作り直さない。
function branchCreateItems(preview: BranchPreviewState): WriteRunItem[] {
  if (preview.status !== "ready") return []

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
  const { state: execution, startWriteRun } = useExecution()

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
  const [preview, setPreview] = useState<BranchPreviewState>({
    status: "idle",
  })
  // 同じプレビューから2回実行すると、1回目で作ったブランチと同名になって全件失敗するため、
  // 作り直すまで実行できないようにする。
  const [executedPreview, setExecutedPreview] = useState(false)
  const [rowRunStatuses, setRowRunStatuses] = useState<RowRunStatuses>({})
  const [startRejection, setStartRejection] = useState<string | undefined>(
    undefined,
  )
  const [previousRun, setPreviousRun] = useState<PreviousRunState>({
    status: "none",
  })
  const requestIdRef = useRef(0)

  useEffect(() => {
    setPatternState(readStored(PATTERN_STORAGE_KEY))
    setSourceState(readStored(SOURCE_STORAGE_KEY))
  }, [])

  // biome-ignore lint/correctness/useExhaustiveDependencies: 値は使わず、変更をトリガーに使う
  useEffect(() => {
    setPreviousRun(
      toPreviousRunState(
        latestMatchingEntry(
          readWriteRunHistory(),
          BRANCH_CREATE_OPERATION_LABEL,
        ),
      ),
    )
  }, [execution.status])

  // このプレビューから始めた実行(と、その失敗分のみの再実行)だけを行に重ねる。
  // 実行の結果パネルを閉じても、行の状態はプレビューを作り直すまで残す。
  useEffect(() => {
    if (!executedPreview || execution.status === "idle") return
    if (execution.run.operationLabel !== BRANCH_CREATE_OPERATION_LABEL) return
    const { run } = execution
    setRowRunStatuses((prev) => mergeRowRunStatuses(prev, run))
  }, [execution, executedPreview])

  const discardPreview = useCallback(() => {
    requestIdRef.current += 1
    setPreview({ status: "idle" })
    setExecutedPreview(false)
    setRowRunStatuses({})
    setStartRejection(undefined)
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

  // 接続先や Namespace が変わったら、それらに紐づくプレビューは意味を失うので消す。
  // biome-ignore lint/correctness/useExhaustiveDependencies: 値は使わず、変更をトリガーに使う
  useEffect(() => {
    discardPreview()
  }, [connection, selected])

  const buildPreview = useCallback(() => {
    if (connection === undefined || selected === undefined) return
    const trimmedSource = source.trim()
    if (trimmedSource.length === 0) return
    if (mode === "pattern" && pattern.trim().length === 0) return

    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    setPreview({ status: "loading" })
    setExecutedPreview(false)
    setRowRunStatuses({})
    setStartRejection(undefined)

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
          )

    const adapter = createPlatformAdapter({
      endpoint: { kind: connection.kind, baseUrl: connection.host },
      token: connection.token,
    })

    const fail = (error: unknown) => {
      if (requestIdRef.current !== requestId) return
      const message =
        error instanceof ConnectionError ? error.message : String(error)
      setPreview({ status: "error", message })
    }

    adapter
      .listRepositories(selected)
      .then((repositoriesReport) => {
        if (requestIdRef.current !== requestId) return

        const targets = repositoriesReport.outcomes
          .filter((outcome) => outcome.status === "fulfilled")
          .map((outcome) => outcome.repository)

        if (targets.length === 0) {
          setPreview({ status: "empty" })
          return
        }

        runBulk(targets, (repository) =>
          computeBranchPreviewRow(
            adapter,
            repository,
            trimmedSource,
            resolveName(repository),
          ),
        )
          .then((report) => {
            if (requestIdRef.current !== requestId) return
            setPreview({
              status: "ready",
              source: trimmedSource,
              now,
              individualSnapshot,
              report,
            })
          })
          .catch(fail)
      })
      .catch(fail)
  }, [
    connection,
    selected,
    source,
    mode,
    pattern,
    dateFormat,
    datetimeFormat,
    individualNames,
  ])

  const execute = useCallback(() => {
    const result = startWriteRun({
      operationLabel: BRANCH_CREATE_OPERATION_LABEL,
      items: branchCreateItems(preview),
    })
    if (result.status === "started") {
      setExecutedPreview(true)
      setStartRejection(undefined)
      return
    }
    setStartRejection(describeWriteRunRejection(result))
  }, [startWriteRun, preview])

  const exportHistory = useCallback(() => {
    downloadWriteRunHistory(readWriteRunHistory())
  }, [])

  if (connection === undefined) return { status: "connection-required" }
  if (selected === undefined) return { status: "namespace-required" }

  const targetCount = branchCreateItems(preview).length
  const writeRunning = execution.status === "running"
  const runProgress =
    executedPreview &&
    execution.status === "running" &&
    execution.run.operationLabel === BRANCH_CREATE_OPERATION_LABEL
      ? summarizeRun(execution.run)
      : undefined
  const individualNamesPending =
    mode === "individual" &&
    preview.status === "ready" &&
    hasPendingIndividualNames(
      preview.report.outcomes.map((outcome) => outcome.repository),
      individualNames,
      preview.individualSnapshot,
    )
  const canExecute =
    preview.status === "ready" &&
    targetCount > 0 &&
    !executedPreview &&
    !individualNamesPending &&
    !writeRunning
  const executeNotice =
    startRejection ??
    (executedPreview
      ? "このプレビューでは実行済みです。もう一度作るにはプレビューを作り直してください。"
      : individualNamesPending
        ? "入力したブランチ名がまだ事前チェックに反映されていません。「プレビューを作成」で反映してください。"
        : execution.status === "running"
          ? describeWriteRunRejection({
              status: "blocked",
              runningOperationLabel: execution.run.operationLabel,
            })
          : undefined)

  const canBuildPreview =
    preview.status !== "loading" &&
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
    targetCount,
    canExecute,
    execute,
    executeNotice,
    individualNamesPending,
    rowRunStatuses,
    runProgress,
    previousRun,
    exportHistory,
  }
}
