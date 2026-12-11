"use client"

import {
  parseStoredSelection,
  type RepositorySelection,
  selectionStorageKey,
} from "./selection"

export function readStoredSelection(
  key: string,
): RepositorySelection | undefined {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? undefined : parseStoredSelection(raw)
  } catch {
    // localStorage に触れないときも、記憶が無いものとして全選択で動き続ける。
    return undefined
  }
}

export function writeStoredSelection(
  key: string,
  selection: RepositorySelection,
): void {
  try {
    localStorage.setItem(key, JSON.stringify(selection))
  } catch {
    // 保存に失敗しても、このセッション中はメモリ上の選択を使う
  }
}

/** 前回の選択の件数。パネルの Namespace の切り替えに添える。記憶が無ければ `undefined`。 */
export interface StoredSelectionSummary {
  total: number
  selected: number
}

export function readSelectionSummary(
  kind: string,
  host: string,
  namespacePath: string,
): StoredSelectionSummary | undefined {
  const stored = readStoredSelection(
    selectionStorageKey(kind, host, namespacePath),
  )
  if (stored === undefined) return undefined
  return { total: stored.known.length, selected: stored.selected.length }
}
