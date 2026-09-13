"use client"

import type { WriteRunHistoryEntry } from "./history"
import { parseWriteRunHistory, toHistoryEntry } from "./history"
import type { WriteRun } from "./types"

/**
 * `localStorage` のキー。`features/connection` の `gbm:connection` と同じく、履歴全体を
 * 1つの JSON 配列にまとめて持つ(キーを分けると中途半端な状態が作れてしまうため)。
 */
const HISTORY_STORAGE_KEY = "gbm:write-run-history"

function readRawHistory(): string | undefined {
  try {
    return localStorage.getItem(HISTORY_STORAGE_KEY) ?? undefined
  } catch {
    // プライベートウィンドウやサイトデータのブロックで localStorage に触れないことがある。
    // その場合も画面を壊さず「履歴なし」として扱う。
    return undefined
  }
}

function writeRawHistory(entries: readonly WriteRunHistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries))
  } catch {
    // 容量超過などで書き込めなくても、実行そのものは止めない。次回はまた古いものから
    // 削除を試みるだけで、書き込めないこと自体は無視してよい。
  }
}

/**
 * 保存されている履歴を、直近30日に絞って読み出す。
 *
 * 読み出すたびに30日の判定をして書き戻す。書き込み時(`appendWriteRunHistory()`)だけで
 * 判定すると、長く開かなかった端末では次に書き込みが起きるまで削除の機会が無く、
 * 古い記録が残り続けるため。
 */
export function readWriteRunHistory(): readonly WriteRunHistoryEntry[] {
  const raw = readRawHistory()
  if (raw === undefined) return []

  const entries = parseWriteRunHistory(raw, Date.now())
  writeRawHistory(entries)
  return entries
}

/**
 * 終わった実行を履歴の先頭に積む。
 *
 * `localStorage` が使えない/容量超過のときも例外を投げない(呼び出し側の実行そのものを
 * 止めないため)。
 */
export function appendWriteRunHistory(run: WriteRun): void {
  try {
    const entry = toHistoryEntry(run)
    const existing = readWriteRunHistory()
    writeRawHistory([entry, ...existing])
  } catch {
    // toHistoryEntry() は純粋な変換なので通常は起きないが、念のため実行を止めない。
  }
}
