"use client"

import { useCallback } from "react"
import { create } from "zustand"
import { readText, writeText } from "../../lib/storage"

/** 保存のキーは利用者の保存値を読み続けるため変えない。 */
const LAST_INPUT_STORAGE_KEYS = {
  tagCreatePattern: "gbm:tag-create-pattern",
  branchCreatePattern: "gbm:branch-create-pattern",
  branchCreateSource: "gbm:branch-create-source",
  changeRequestSource: "gbm:change-request-source",
  changeRequestTarget: "gbm:change-request-target",
  changeRequestTitle: "gbm:change-request-title",
  ciBranch: "gbm:ci-branch",
  ciWorkflow: "gbm:ci-workflow",
  defaultBranch: "gbm:default-branch",
} as const

export type LastInputField = keyof typeof LAST_INPUT_STORAGE_KEYS

const FIELDS = Object.keys(LAST_INPUT_STORAGE_KEYS) as LastInputField[]

interface LastInputState {
  values: Record<LastInputField, string>
  hydrate: () => void
  setValue: (field: LastInputField, value: string) => void
}

const EMPTY_VALUES = Object.fromEntries(
  FIELDS.map((field) => [field, ""]),
) as Record<LastInputField, string>

// 初期値はサーバーと同じ空文字にしておき、マウント後に `hydrate` で保存値へ合わせる
// (`features/connection` の store と同じくハイドレーション不一致を避けるため)。
export const useLastInputStore = create<LastInputState>()((set) => ({
  values: EMPTY_VALUES,
  hydrate: () =>
    set({
      values: Object.fromEntries(
        FIELDS.map((field) => [
          field,
          readText(LAST_INPUT_STORAGE_KEYS[field]) ?? "",
        ]),
      ) as Record<LastInputField, string>,
    }),
  setValue: (field, value) => {
    writeText(LAST_INPUT_STORAGE_KEYS[field], value)
    set((state) => ({ values: { ...state.values, [field]: value } }))
  },
}))

/** 最後に使った入力。値を変えると localStorage にも保存する。 */
export function useLastInput(
  field: LastInputField,
): [string, (value: string) => void] {
  const value = useLastInputStore((s) => s.values[field])
  const setValue = useLastInputStore((s) => s.setValue)
  const set = useCallback(
    (next: string) => setValue(field, next),
    [field, setValue],
  )
  return [value, set]
}
