"use client"

import { useTheme } from "./ThemeProvider"
import styles from "./ThemeToggleButton.module.css"

export function ThemeToggleButton() {
  const { theme, toggleTheme } = useTheme()
  const nextLabel =
    theme === "dark" ? "ライトテーマに切り替え" : "ダークテーマに切り替え"

  return (
    <button
      type="button"
      className={styles.button}
      onClick={toggleTheme}
      title={nextLabel}
      aria-label={nextLabel}
    >
      <span aria-hidden="true">{theme === "dark" ? "☾" : "☀"}</span>
    </button>
  )
}
