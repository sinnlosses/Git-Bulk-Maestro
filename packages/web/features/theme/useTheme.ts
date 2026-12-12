"use client"

import { create } from "zustand"
import { writeText } from "../../lib/storage"
import { THEME_STORAGE_KEY, type Theme } from "./types"

interface ThemeState {
  theme: Theme
  hydrate: () => void
  toggleTheme: () => void
}

// THEME_INIT_SCRIPT が既に html に当てているので、初期値はサーバーと同じ既定値に
// しておき、マウント後に `hydrate` で実際の値へ合わせる(ハイドレーション不一致を避ける)。
export const useTheme = create<ThemeState>()((set) => ({
  theme: "dark",
  hydrate: () =>
    set({
      theme:
        document.documentElement.dataset.theme === "light" ? "light" : "dark",
    }),
  toggleTheme: () =>
    set((state) => {
      const next: Theme = state.theme === "dark" ? "light" : "dark"
      document.documentElement.dataset.theme = next
      writeText(THEME_STORAGE_KEY, next)
      return { theme: next }
    }),
}))
