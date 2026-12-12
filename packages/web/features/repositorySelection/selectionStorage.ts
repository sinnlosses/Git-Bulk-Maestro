"use client"

import { readJson, writeJson } from "../../lib/storage"
import {
  type RepositorySelection,
  repositorySelectionSchema,
  selectionStorageKey,
} from "./selection"

export function readStoredSelection(
  key: string,
): RepositorySelection | undefined {
  return readJson(key, repositorySelectionSchema)
}

export function writeStoredSelection(
  key: string,
  selection: RepositorySelection,
): void {
  writeJson(key, selection)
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
