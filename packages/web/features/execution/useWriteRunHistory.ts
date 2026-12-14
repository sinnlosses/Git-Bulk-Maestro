"use client"

import { create } from "zustand"
import { readText, writeJson } from "../../lib/storage"
import type { WriteRunHistoryEntry } from "./history"
import { parseWriteRunHistory, toHistoryEntry } from "./history"
import type { WriteRun } from "./types"

/**
 * 保存のキー。`features/connection` の `gcon:connection` と同じく、履歴全体を
 * 1つの JSON 配列にまとめて持つ(キーを分けると中途半端な状態が作れてしまうため)。
 */
const HISTORY_STORAGE_KEY = "gcon:write-run-history"

/**
 * 保存されている履歴を、直近30日に絞って読み出す。
 *
 * 読み出すたびに30日の判定をして書き戻す。書き込み時(`append()`)だけで
 * 判定すると、長く開かなかった端末では次に書き込みが起きるまで削除の機会が無く、
 * 古い記録が残り続けるため。
 */
function readEntries(): readonly WriteRunHistoryEntry[] {
  const raw = readText(HISTORY_STORAGE_KEY)
  if (raw === undefined) return []

  const entries = parseWriteRunHistory(raw, Date.now())
  writeJson(HISTORY_STORAGE_KEY, entries)
  return entries
}

interface WriteRunHistoryState {
  /** 履歴(新しい順)。`undefined` は未読み込み。 */
  entries: readonly WriteRunHistoryEntry[] | undefined
  hydrate: () => void
  /**
   * 終わった実行を履歴の先頭に積む。保存先が使えない/容量超過のときも例外を投げない
   * (呼び出し側の実行そのものを止めないため)。
   */
  append: (run: WriteRun) => void
}

// 初期値はサーバーと同じ「未読み込み」にしておき、マウント後に `hydrate` で保存値へ合わせる
// (`features/connection` の store と同じくハイドレーション不一致を避けるため)。
export const useWriteRunHistory = create<WriteRunHistoryState>()((set) => ({
  entries: undefined,
  hydrate: () => set({ entries: readEntries() }),
  append: (run) => {
    try {
      // 別のタブが書いた分を落とさないよう、保存値を読み直してから積む。
      const next = [toHistoryEntry(run), ...readEntries()]
      writeJson(HISTORY_STORAGE_KEY, next)
      set({ entries: next })
    } catch {
      // toHistoryEntry() は純粋な変換なので通常は起きないが、念のため実行を止めない。
    }
  },
}))
