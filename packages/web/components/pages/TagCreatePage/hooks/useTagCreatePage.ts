"use client"

import {
  type BulkReport,
  ConnectionError,
  createPlatformAdapter,
  type DateFormat,
  type DateTimeFormat,
  evaluateTagPrecheck,
  isTagCreationTarget,
  latestReleaseTag,
  type Namespace,
  type PatternResolution,
  type RepositoryRef,
  repositoryPath,
  resolvePattern,
  runBulk,
  type Tag,
  type TagPrecheckResult,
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

/**
 * 実行の進行状況に出す操作の名前。画面の見出しにも使う(同じ操作を2つの言葉で
 * 呼ばないようにするため)。
 */
export const TAG_CREATE_OPERATION_LABEL = "タグ作成"

/** タグ名の決め方。パターンモードと個別入力モードは排他(`docs/glossary.md`「パターン」)。 */
export type TagNameMode = "pattern" | "individual"

export const TAG_NAME_MODE_OPTIONS: readonly TagNameMode[] = [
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

// `<select>` / ラジオの `onChange` は素の `string` しかくれないため、既知の値かを
// 確かめてから使う。`as` でのキャストは避け、リテラルを列挙して判定する。
function isDateFormat(value: string): value is DateFormat {
  switch (value) {
    case "YYYY-MM-DD":
    case "YYYYMMDD":
    case "YY.MM.DD":
      return true
    default:
      return false
  }
}

function isDateTimeFormat(value: string): value is DateTimeFormat {
  switch (value) {
    case "YYYY-MM-DD-HHmm":
    case "YYYYMMDD-HHmm":
      return true
    default:
      return false
  }
}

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

/** タグ作成プレビューの1行。`packages/cli/src/commands/tag.ts` の `TagPreviewRow` と同じ形。 */
export interface TagPreviewRow {
  repository: RepositoryRef
  latestTag: Tag | undefined
  newTagResolution: PatternResolution
  hasTargetBranch: boolean
  precheck: TagPrecheckResult
}

/** プレビュー(一覧)の組み立て状態。 */
export type TagPreviewState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "empty" }
  | {
      status: "ready"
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
      report: BulkReport<TagPreviewRow>
    }

/** 「前回の実行」の一覧に出す、リポジトリ1件分の行。 */
export interface PreviousRunResultRow {
  repository: string
  succeeded: boolean
  reason: string | undefined
  artifactName: string | undefined
  artifactUrl: string | undefined
}

/**
 * このタグ作成画面での、直近の実行の記録(`docs/design-mock.md`「前回の実行」)。
 *
 * `ExecutionProgress`(画面の隅の進行状況)が閉じられた後も、直近30日以内であれば
 * ここに残り続ける(`localStorage` の履歴から読む)。
 */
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

// GitHub/GitLab どちらの `PlatformAdapter` でも、対象ブランチの有無だけを読み取り専用で
// 確かめる手段が無い(`hasCommitsSince` は比較対象のタグが必須)。既存タグがある場合に限り
// `hasCommitsSince` を試し、失敗を「対象ブランチが無い」とみなす。既存タグが無いリポジトリでは
// この判定自体ができない(`packages/cli/src/commands/tag.ts` の `computeRow` と同じ制約)。
async function computeRow(
  adapter: {
    listTags: (repository: RepositoryRef) => Promise<Tag[]>
    hasCommitsSince: (
      repository: RepositoryRef,
      tag: Tag,
      ref: string,
    ) => Promise<boolean>
  },
  repository: RepositoryRef,
  ref: string,
  resolveName: (
    repository: RepositoryRef,
    existingTags: readonly Tag[],
  ) => PatternResolution,
): Promise<TagPreviewRow> {
  const existingTags = await adapter.listTags(repository)
  const latestTag = latestReleaseTag(existingTags)
  const newTagResolution = resolveName(repository, existingTags)

  let hasTargetBranch = true
  let hasCommitsSinceLatestTag = true
  if (latestTag !== undefined) {
    try {
      hasCommitsSinceLatestTag = await adapter.hasCommitsSince(
        repository,
        latestTag,
        ref,
      )
    } catch {
      hasTargetBranch = false
    }
  }

  const precheck = evaluateTagPrecheck({
    repository,
    existingTags,
    nameResolution: newTagResolution,
    hasTargetBranch,
    hasCommitsSinceLatestTag,
  })

  return { repository, latestTag, newTagResolution, hasTargetBranch, precheck }
}

// 個別入力モードは常に resolved 前提だが(`packages/core/src/domain/precheck.ts`)、
// 未入力の行はここで unresolved にして「状態」列に理由を出す。パターン側の unresolved
// (自動採番できない、など)と同じ見せ方に揃うため、core への変更は不要。
function resolveIndividualName(raw: string): PatternResolution {
  const trimmed = raw.trim()
  return trimmed.length > 0
    ? { status: "resolved", value: trimmed }
    : { status: "unresolved", reason: "タグ名が未入力です" }
}

// 実行の対象と、その1件ごとの入力。対象の絞り込みは `core` の `isTagCreationTarget()` に
// 任せ、プレビューの「対象」バッジと同じ判定を使う(判定の規則を web に書き直さない)。
// タグ名はプレビューで解決した値をそのまま持たせる。実行時に作り直すと `{datetime}` が
// 動いて別の名前になる(`docs/requirements.md`「タグ作成 / 日時」)。
function tagCreateItems(
  preview: TagPreviewState,
  includeUnchanged: boolean,
): WriteRunItem[] {
  if (preview.status !== "ready") return []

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
  const { state: execution, startWriteRun } = useExecution()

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
  const [preview, setPreview] = useState<TagPreviewState>({ status: "idle" })
  // 今出ているプレビューで実行を開始したか。同じプレビューから2回実行すると、1回目で
  // 作ったタグと同名になって全件失敗するため、作り直すまで実行できないようにする。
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
  // 進行中のプレビュー組み立てだけを反映するための通し番号(作り直しや対象変更で
  // 古い応答を無視する)。
  const requestIdRef = useRef(0)

  useEffect(() => {
    setPatternState(readStoredPattern())
  }, [])

  // マウント時と、実行が終わった直後に「前回の実行」を読み直す。`execution.status` が
  // "finished" になった時点で `appendWriteRunHistory()`(`features/execution`)がすでに
  // 書き込みを終えているので、そのタイミングで読めば最新の記録が拾える。
  // biome-ignore lint/correctness/useExhaustiveDependencies: 値は使わず、変更をトリガーに使う
  useEffect(() => {
    setPreviousRun(
      toPreviousRunState(
        latestMatchingEntry(readWriteRunHistory(), TAG_CREATE_OPERATION_LABEL),
      ),
    )
  }, [execution.status])

  // このプレビューから始めた実行(と、その失敗分のみの再実行)だけを行に重ねる。
  // 実行の結果パネルを閉じても、行の状態はプレビューを作り直すまで残す。
  useEffect(() => {
    if (!executedPreview || execution.status === "idle") return
    if (execution.run.operationLabel !== TAG_CREATE_OPERATION_LABEL) return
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

  // 接続先や Namespace が変わったら、それらに紐づくプレビューは意味を失うので消す。
  // 入力(対象ブランチ・パターン・個別入力の値)はここでは消さない
  // (パターンは画面ごとに記憶する値、個別入力は画面を離れるまで保持する値のため)。
  // biome-ignore lint/correctness/useExhaustiveDependencies: 値は使わず、変更をトリガーに使う
  useEffect(() => {
    discardPreview()
  }, [connection, selected])

  const buildPreview = useCallback(() => {
    if (connection === undefined || selected === undefined) return
    const trimmedRef = ref.trim()
    if (trimmedRef.length === 0) return
    if (mode === "pattern" && pattern.trim().length === 0) return

    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    setPreview({ status: "loading" })
    setExecutedPreview(false)
    setRowRunStatuses({})
    setStartRejection(undefined)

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
    ): PatternResolution => {
      if (mode === "pattern") {
        return resolvePattern(pattern, repository, existingTags, now, {
          date: dateFormat,
          datetime: datetimeFormat,
        })
      }
      return resolveIndividualName(
        individualSnapshot[repositoryPath(repository)] ?? "",
      )
    }

    const adapter = createPlatformAdapter({
      endpoint: { kind: connection.kind, baseUrl: connection.host },
      token: connection.token,
    })

    adapter
      .listRepositories(selected)
      .then((repositoriesReport) => {
        if (requestIdRef.current !== requestId) return

        // `listRepositories()` が返すのは `RepositorySummary` だが、タグ作成では
        // `RepositoryRef` だけが要る。1件の取得に失敗した行はここで除外する
        // (`packages/cli/src/commands/tag.ts` の `fulfilledRowsOfRepositories` と同じ制約。
        // core にリポジトリ参照だけを返す軽量な一覧関数が無いため)。
        const targets = repositoriesReport.outcomes
          .filter((outcome) => outcome.status === "fulfilled")
          .map((outcome) => outcome.repository)

        if (targets.length === 0) {
          setPreview({ status: "empty" })
          return
        }

        runBulk(targets, (repository) =>
          computeRow(adapter, repository, trimmedRef, resolveName),
        )
          .then((report) => {
            if (requestIdRef.current !== requestId) return
            setPreview({
              status: "ready",
              ref: trimmedRef,
              now,
              individualSnapshot,
              report,
            })
          })
          .catch((error: unknown) => {
            if (requestIdRef.current !== requestId) return
            const message =
              error instanceof ConnectionError ? error.message : String(error)
            setPreview({ status: "error", message })
          })
      })
      .catch((error: unknown) => {
        if (requestIdRef.current !== requestId) return
        const message =
          error instanceof ConnectionError ? error.message : String(error)
        setPreview({ status: "error", message })
      })
  }, [
    connection,
    selected,
    ref,
    mode,
    pattern,
    dateFormat,
    datetimeFormat,
    individualNames,
  ])

  const execute = useCallback(() => {
    const result = startWriteRun({
      operationLabel: TAG_CREATE_OPERATION_LABEL,
      items: tagCreateItems(preview, includeUnchanged),
    })
    if (result.status === "started") {
      setExecutedPreview(true)
      setStartRejection(undefined)
      return
    }
    setStartRejection(describeWriteRunRejection(result))
  }, [startWriteRun, preview, includeUnchanged])

  // 対象は「タグ作成」の直近の記録だけではなく、履歴(直近30日分すべて)。他の書き込み操作
  // (将来のブランチ作成など)を残せるようにするため、この画面の判定では絞り込まない。
  const exportHistory = useCallback(() => {
    downloadWriteRunHistory(readWriteRunHistory())
  }, [])

  if (connection === undefined) return { status: "connection-required" }
  if (selected === undefined) return { status: "namespace-required" }

  const targetCount = tagCreateItems(preview, includeUnchanged).length
  // 他の書き込み操作が走っている間は押せない。理由は `executeNotice` に出す
  // (押せないボタンだけを見せると、何を待てばよいのか画面から分からないため)。
  const writeRunning = execution.status === "running"
  const runProgress =
    executedPreview &&
    execution.status === "running" &&
    execution.run.operationLabel === TAG_CREATE_OPERATION_LABEL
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
        ? "入力したタグ名がまだ事前チェックに反映されていません。「プレビューを作成」で反映してください。"
        : execution.status === "running"
          ? describeWriteRunRejection({
              status: "blocked",
              runningOperationLabel: execution.run.operationLabel,
            })
          : undefined)

  const trimmedRef = ref.trim()
  const canBuildPreview =
    preview.status !== "loading" &&
    trimmedRef.length > 0 &&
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

export { isDateFormat, isDateTimeFormat }
