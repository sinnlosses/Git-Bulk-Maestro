"use client"

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react"
import { THEME_STORAGE_KEY, type Theme } from "./types"

interface ThemeContextValue {
  theme: Theme
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined)

function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark"
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // THEME_INIT_SCRIPT が既に html に当てているので、初期値はサーバーと同じ既定値に
  // しておき、マウント後に実際の値へ合わせる(ハイドレーション不一致を避ける)。
  const [theme, setTheme] = useState<Theme>("dark")

  useEffect(() => setTheme(currentTheme()), [])

  const toggleTheme = useCallback(() => {
    setTheme((previous) => {
      const next: Theme = previous === "dark" ? "light" : "dark"
      document.documentElement.dataset.theme = next
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next)
      } catch {
        // プライベートモード等で localStorage が使えない場合は、このセッションだけ反映する
      }
      return next
    })
  }, [])

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext)
  if (value === undefined) {
    throw new Error("useTheme は ThemeProvider の内側で呼ぶこと")
  }
  return value
}
