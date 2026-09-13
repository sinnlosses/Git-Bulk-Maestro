"use client"

import type { ReactNode } from "react"
import { ConnectionProvider } from "../../features/connection"
import { NamespaceProvider } from "../../features/namespace"
import { ThemeProvider } from "../../features/theme"

/**
 * アプリ全体に掛けるプロバイダの置き場。
 *
 * 実行中ジョブの状態など、他に横断的な関心事を足すときはここに積む。`NamespaceProvider` は
 * 接続設定(`ConnectionProvider`)を見に行くため、その内側に置く。
 */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <ConnectionProvider>
        <NamespaceProvider>{children}</NamespaceProvider>
      </ConnectionProvider>
    </ThemeProvider>
  )
}
