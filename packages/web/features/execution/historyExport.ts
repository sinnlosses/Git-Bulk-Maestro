"use client"

import type { WriteRunHistoryEntry } from "./history"

/**
 * 履歴を JSON ファイルとして端末に保存させる。
 *
 * Web はサーバーを持たないため、`Blob` + `URL.createObjectURL` + `<a download>` で
 * ブラウザにダウンロードさせるのが、残したい履歴をアーカイブする唯一の方法になる
 * (`docs/glossary.md`「実行」)。
 */
export function downloadWriteRunHistory(
  entries: readonly WriteRunHistoryEntry[],
): void {
  // 人間向けの装飾(見出しやコメント)を混ぜず、`JSON.parse` できる形のまま書き出す。
  const json = JSON.stringify(entries, undefined, 2)
  const blob = new Blob([json], { type: "application/json" })
  const url = URL.createObjectURL(blob)

  try {
    const link = document.createElement("a")
    link.href = url
    link.download = `gbm-write-run-history-${Date.now()}.json`
    link.click()
  } finally {
    URL.revokeObjectURL(url)
  }
}
