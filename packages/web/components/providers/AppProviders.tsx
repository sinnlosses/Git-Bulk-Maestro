"use client"

import type { ReactNode } from "react"
import { ConnectionProvider } from "../../features/connection"
import { ThemeProvider } from "../../features/theme"

/**
 * アプリ全体に掛けるプロバイダの置き場。
 *
 * 実行中ジョブの状態など、他に横断的な関心事を足すときはここに積む。
 */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <ConnectionProvider>{children}</ConnectionProvider>
    </ThemeProvider>
  )
}
