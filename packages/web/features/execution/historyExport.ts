"use client"

import { downloadTextFile } from "@/lib/download"
import type { WriteRunHistoryEntry } from "./history"

/**
 * 履歴を JSON ファイルとして端末に保存させる。
 * 人間向けの装飾(見出しやコメント)を混ぜず、`JSON.parse` できる形のまま書き出す。
 */
export function downloadWriteRunHistory(
  entries: readonly WriteRunHistoryEntry[],
): void {
  downloadTextFile(
    `gcon-write-run-history-${Date.now()}.json`,
    "application/json",
    JSON.stringify(entries, undefined, 2),
  )
}
