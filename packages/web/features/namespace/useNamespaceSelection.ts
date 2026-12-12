"use client"

import type { Namespace } from "@git-bulk-maestro/core"
import { create } from "zustand"
import { readJson, removeKey, writeJson } from "../../lib/storage"
import { NAMESPACE_STORAGE_KEY, storedNamespaceSelectionSchema } from "./types"

interface NamespaceSelectionState {
  /** 選んだ Namespace の path。`undefined` は未選択(未読み込みを含む)。 */
  selectedPath: string | undefined
  hydrate: () => void
  selectNamespace: (namespace: Namespace) => void
  /** 選択が届いた一覧に無ければ(消えた・接続先が変わった)未選択に倒し、保存値も消す。 */
  dropUnlisted: (namespaces: readonly Namespace[]) => void
}

// 初期値はサーバーと同じ「未選択」にしておき、マウント後に `hydrate` で保存値へ合わせる
// (`features/connection` の store と同じくハイドレーション不一致を避けるため)。
export const useNamespaceSelection = create<NamespaceSelectionState>()(
  (set, get) => ({
    selectedPath: undefined,
    hydrate: () =>
      set({
        selectedPath: readJson(
          NAMESPACE_STORAGE_KEY,
          storedNamespaceSelectionSchema,
        )?.path,
      }),
    selectNamespace: (namespace) => {
      writeJson(NAMESPACE_STORAGE_KEY, { path: namespace.path })
      set({ selectedPath: namespace.path })
    },
    dropUnlisted: (namespaces) => {
      const { selectedPath } = get()
      if (
        selectedPath === undefined ||
        namespaces.some((namespace) => namespace.path === selectedPath)
      ) {
        return
      }
      removeKey(NAMESPACE_STORAGE_KEY)
      set({ selectedPath: undefined })
    },
  }),
)
