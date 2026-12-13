"use client"

import { create } from "zustand"
import {
  deselectRepositories,
  markAllKnown,
  type RepositorySelection,
  resolveSelection,
  selectRepositories,
  toggleRepository,
} from "./selection"
import { readStoredSelection, writeStoredSelection } from "./selectionStorage"

interface RepositorySelectionState {
  /** `selectionStorageKey` ごとの選択。一覧が届くまで(`resolve` が呼ばれるまで)は無い。 */
  selections: Readonly<Record<string, RepositorySelection>>
  /** 狭い幅の要約の選択のシートが開いているか。プレビューの「対象の選択を変更」から開けるよう、ここで持つ。 */
  panelOpen: boolean
  setPanelOpen: (open: boolean) => void
  /** 選択のパネルが Namespace の一覧とリポジトリの一覧のどちらを出すか。 */
  panelView: "repositories" | "namespaces"
  setPanelView: (view: "repositories" | "namespaces") => void
  /** 一覧が届いたとき。保存値をいまの一覧に合わせ、書き戻す。 */
  resolve: (storageKey: string, current: readonly string[]) => void
  toggle: (storageKey: string, path: string) => void
  select: (storageKey: string, paths: readonly string[]) => void
  deselect: (storageKey: string, paths: readonly string[]) => void
  /** パネルを閉じるとき。いまある新規のリポジトリを既知にする。 */
  markKnown: (storageKey: string, current: readonly string[]) => void
}

export const useRepositorySelectionStore = create<RepositorySelectionState>()(
  (set, get) => {
    const put = (storageKey: string, selection: RepositorySelection) => {
      writeStoredSelection(storageKey, selection)
      set({ selections: { ...get().selections, [storageKey]: selection } })
    }
    const update = (
      storageKey: string,
      change: (selection: RepositorySelection) => RepositorySelection,
    ) => {
      const selection = get().selections[storageKey]
      if (selection !== undefined) put(storageKey, change(selection))
    }

    return {
      selections: {},
      panelOpen: false,
      setPanelOpen: (open) => set({ panelOpen: open }),
      panelView: "repositories",
      setPanelView: (view) => set({ panelView: view }),
      resolve: (storageKey, current) =>
        put(
          storageKey,
          resolveSelection(readStoredSelection(storageKey), current),
        ),
      toggle: (storageKey, path) =>
        update(storageKey, (selection) => toggleRepository(selection, path)),
      select: (storageKey, paths) =>
        update(storageKey, (selection) => selectRepositories(selection, paths)),
      deselect: (storageKey, paths) =>
        update(storageKey, (selection) =>
          deselectRepositories(selection, paths),
        ),
      markKnown: (storageKey, current) =>
        update(storageKey, (selection) => markAllKnown(selection, current)),
    }
  },
)
