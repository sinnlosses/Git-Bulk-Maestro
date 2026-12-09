import type { RepositoryRef } from "@git-bulk-maestro/core"
import type { RunArtifact, WriteRun } from "./types"
import { summarizeRun } from "./types"

// 履歴として保持する期間。「直近30日」(`docs/requirements.md`「実行の共通仕様」)。
const RETENTION_DAYS = 30
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000

/** 作成物の表示情報。リンクはプラットフォームが URL を返した場合だけ持つ。 */
export interface HistoryArtifactInfo {
  name: string
  url: string | undefined
}

/** 履歴1件が持つ、リポジトリ1件分の結果。 */
export interface WriteRunHistoryResult {
  repository: RepositoryRef
  succeeded: boolean
  /** 失敗の理由。成功した行では undefined。 */
  reason: string | undefined
  /** 作られたものの情報。失敗した行では undefined。 */
  artifact: HistoryArtifactInfo | undefined
}

/**
 * 実行を1回分、記録として残す形(`docs/glossary.md`「実行」)。
 *
 * アクセストークンは持たない(`WriteRun` 自体が持っていないため、変換元にも含まれない)。
 * `startedAt` は ISO 8601 文字列で持つ(`JSON.stringify` でそのまま書き出せて、`Date.parse`
 * で読み戻せる形)。
 */
export interface WriteRunHistoryEntry {
  id: string
  operationLabel: string
  startedAt: string
  targetCount: number
  succeededCount: number
  failedCount: number
  results: readonly WriteRunHistoryResult[]
}

// 作られたものの見せ方。`RunArtifact` の種別を足したときに型エラーで気づけるよう
// `default` を置かない(`ExecutionProgress` の表示と同じ規則)。
export function artifactCells(artifact: RunArtifact): HistoryArtifactInfo {
  switch (artifact.kind) {
    case "tag":
      return { name: artifact.tag.name, url: artifact.tag.webUrl }
    case "branch":
      return { name: artifact.branch.name, url: artifact.branch.webUrl }
  }
}

/** 終わった実行から履歴レコードを作る。件数は `summarizeRun()` の値をそのまま使う。 */
export function toHistoryEntry(run: WriteRun): WriteRunHistoryEntry {
  const summary = summarizeRun(run)
  return {
    id: run.id,
    operationLabel: run.operationLabel,
    startedAt: run.startedAt.toISOString(),
    targetCount: summary.total,
    succeededCount: summary.succeeded,
    failedCount: summary.failed,
    results: run.outcomes.map((outcome) =>
      outcome.status === "rejected"
        ? {
            repository: outcome.repository,
            succeeded: false,
            reason: outcome.reason,
            artifact: undefined,
          }
        : {
            repository: outcome.repository,
            succeeded: true,
            reason: undefined,
            artifact: artifactCells(outcome.value),
          },
    ),
  }
}

// 直近30日より古いかどうかの判定。`nowMs` は呼び出し側から受け取り、この関数の内部で
// `Date.now()` を呼ばない(テストのため。`CLAUDE.md`)。
//
// 境界(ちょうど30日経過)は保持側に倒す。「直近30日」を経過ミリ秒での比較にすると、
// 30日目の記録だけが開く時刻によって見えたり消えたりするのを避けるため、
// 「経過が30日ぴったりまでは残す」(`<=`)を採用する。
function isWithinRetention(startedAtMs: number, nowMs: number): boolean {
  return nowMs - startedAtMs <= RETENTION_MS
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function parseRepository(value: unknown): RepositoryRef | undefined {
  if (!isRecord(value)) return undefined
  const { namespace, name } = value
  if (typeof namespace !== "string" || namespace.length === 0) return undefined
  if (typeof name !== "string" || name.length === 0) return undefined
  return { namespace, name }
}

function parseArtifact(value: unknown): HistoryArtifactInfo | undefined {
  if (value === undefined) return undefined
  if (!isRecord(value)) return undefined
  const { name, url } = value
  if (typeof name !== "string" || name.length === 0) return undefined
  if (url !== undefined && typeof url !== "string") return undefined
  return { name, url }
}

function parseResult(value: unknown): WriteRunHistoryResult | undefined {
  if (!isRecord(value)) return undefined
  const { succeeded, reason } = value
  const repository = parseRepository(value.repository)
  if (repository === undefined) return undefined
  if (typeof succeeded !== "boolean") return undefined
  if (reason !== undefined && typeof reason !== "string") return undefined
  const artifact = parseArtifact(value.artifact)
  return { repository, succeeded, reason, artifact }
}

// 1件でも壊れている行があれば、そのレコード全体を捨てる(部分的な復元はしない)。
function parseResults(
  value: unknown,
): readonly WriteRunHistoryResult[] | undefined {
  if (!Array.isArray(value)) return undefined
  const results: WriteRunHistoryResult[] = []
  for (const raw of value) {
    const result = parseResult(raw)
    if (result === undefined) return undefined
    results.push(result)
  }
  return results
}

function parseEntry(value: unknown): WriteRunHistoryEntry | undefined {
  if (!isRecord(value)) return undefined
  const {
    id,
    operationLabel,
    startedAt,
    targetCount,
    succeededCount,
    failedCount,
  } = value
  if (typeof id !== "string" || id.length === 0) return undefined
  if (typeof operationLabel !== "string" || operationLabel.length === 0) {
    return undefined
  }
  if (typeof startedAt !== "string") return undefined
  if (Number.isNaN(Date.parse(startedAt))) return undefined
  if (typeof targetCount !== "number") return undefined
  if (typeof succeededCount !== "number") return undefined
  if (typeof failedCount !== "number") return undefined
  const results = parseResults(value.results)
  if (results === undefined) return undefined

  return {
    id,
    operationLabel,
    startedAt,
    targetCount,
    succeededCount,
    failedCount,
    results,
  }
}

/**
 * 保存されている(かもしれない)JSON 文字列から、有効な履歴レコードだけを取り出す。
 *
 * JSON として読めない・フィールドが足りない・日時が読めないレコードは捨てる。
 * 直近30日より古いレコードも落とし、新しい順(実行開始が新しいもの順)に並べて返す。
 * `nowMs` は呼び出し側から受け取る(この関数の内部で `Date.now()` を呼ばない)。
 */
export function parseWriteRunHistory(
  raw: string,
  nowMs: number,
): WriteRunHistoryEntry[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []

  const entries: WriteRunHistoryEntry[] = []
  for (const item of parsed) {
    const entry = parseEntry(item)
    if (entry === undefined) continue
    if (!isWithinRetention(Date.parse(entry.startedAt), nowMs)) continue
    entries.push(entry)
  }

  return entries.sort(
    (a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt),
  )
}

/** 指定した操作名の、最新の履歴レコード。`entries` は新しい順であること。 */
export function latestMatchingEntry(
  entries: readonly WriteRunHistoryEntry[],
  operationLabel: string,
): WriteRunHistoryEntry | undefined {
  return entries.find((entry) => entry.operationLabel === operationLabel)
}
