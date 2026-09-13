"use client"

import type { ReactNode } from "react"
import { ThemeProvider } from "../../features/theme"

/**
 * アプリ全体に掛けるプロバイダの置き場。
 *
 * 接続設定(トークン・ホスト)や実行中ジョブの状態を足すときは、ここに積む。
 */
export function AppProviders({ children }: { children: ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>
}
