"use client"

import { QueryClientProvider } from "@tanstack/react-query"
import { type ReactNode, useEffect } from "react"
import { useConnection } from "../../features/connection"
import { useExecution, useWriteRunHistory } from "../../features/execution"
import {
  useDropUnlistedNamespace,
  useNamespaceSelection,
} from "../../features/namespace"
import { RepositorySelectionProvider } from "../../features/repositorySelection"
import { useTheme } from "../../features/theme"
import { useLastInputStore } from "../../features/writeOperation"
import { queryClient } from "../../lib/queryClient"

/**
 * 接続設定・テーマ・Namespace の選択・書き込み操作の実行状態と最後に使った入力は Provider の外の store に置く。静的書き出しの
 * 初回描画には `localStorage` が無いため、`useHydrateStores` がマウント後に保存値へ合わせる。
 */
function useHydrateStores() {
  useEffect(() => {
    useTheme.getState().hydrate()
    useConnection.getState().hydrate()
    useNamespaceSelection.getState().hydrate()
    useWriteRunHistory.getState().hydrate()
    useLastInputStore.getState().hydrate()
  }, [])
}

// 実行中にタブを閉じる・再読み込みすると、実行は途中で切れ、途中経過をどこにも残していない
// ので復元できない。離脱前に確認を出すのが唯一の止め方なので、走っている間だけ登録する
// (併せて進捗の表示にも復元できない旨を出している)。
function useWarnBeforeUnloadWhileRunning() {
  const running = useExecution((s) => s.state.status === "running")
  useEffect(() => {
    if (!running) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [running])
}

/**
 * アプリ全体に掛けるプロバイダの置き場。
 *
 * 横断的な関心事を足すときはここに積む。`QueryClientProvider` は、全プロバイダと画面が
 * `useQuery`・`useMutation` を使えるよう一番外側に置く。
 */
export function AppProviders({ children }: { children: ReactNode }) {
  useHydrateStores()
  useWarnBeforeUnloadWhileRunning()
  useDropUnlistedNamespace()

  return (
    <QueryClientProvider client={queryClient}>
      <RepositorySelectionProvider>{children}</RepositorySelectionProvider>
    </QueryClientProvider>
  )
}
