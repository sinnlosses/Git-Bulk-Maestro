import { describeWriteArtifact } from "@git-bulk-maestro/core"
import { z } from "zod"
import { parseJson } from "../../lib/storage"
import type { WriteRun } from "./types"
import { summarizeRun } from "./types"

// 履歴として保持する期間。「直近30日」(`docs/requirements.md`「実行の共通仕様」)。
const RETENTION_DAYS = 30
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000

// 作られたものの名前とリンク。保存済みの記録を読めるよう、種別ごとの値ではなく名前と
// リンクだけを持つ。壊れているときは捨てて、記録そのものは残す。
const artifactSchema = z
  .object({ name: z.string().min(1), url: z.string().optional() })
  .optional()
  .catch(undefined)

/**
 * 履歴1件が持つ、リポジトリ1件分の結果。
 *
 * `reason` は失敗の理由で、成功した行では無い。`artifact` は失敗した行では無い。
 */
const resultSchema = z.object({
  repository: z.object({
    namespace: z.string().min(1),
    name: z.string().min(1),
  }),
  succeeded: z.boolean(),
  reason: z.string().optional(),
  artifact: artifactSchema,
})

export type WriteRunHistoryResult = z.infer<typeof resultSchema>

/**
 * 実行を1回分、記録として残す形(`docs/glossary.md`「実行」)。
 *
 * アクセストークンは持たない(`WriteRun` 自体が持っていないため、変換元にも含まれない)。
 * `startedAt` は ISO 8601 文字列で持つ(`JSON.stringify` でそのまま書き出せて、`Date.parse`
 * で読み戻せる形)。結果の1件でも壊れていれば、そのレコード全体を捨てる(部分的な復元はしない)。
 */
const entrySchema = z.object({
  id: z.string().min(1),
  operationLabel: z.string().min(1),
  startedAt: z.string().refine((value) => !Number.isNaN(Date.parse(value))),
  targetCount: z.number(),
  succeededCount: z.number(),
  failedCount: z.number(),
  results: z.array(resultSchema),
})

export type WriteRunHistoryEntry = z.infer<typeof entrySchema>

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
            artifact: describeWriteArtifact(outcome.value),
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
  const items = parseJson(raw, z.array(z.unknown())) ?? []

  const entries = items.flatMap((item) => {
    const parsed = entrySchema.safeParse(item)
    return parsed.success &&
      isWithinRetention(Date.parse(parsed.data.startedAt), nowMs)
      ? [parsed.data]
      : []
  })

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
