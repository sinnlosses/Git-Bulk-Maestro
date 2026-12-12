"use client"

import { QueryClientProvider } from "@tanstack/react-query"
import { type ReactNode, useEffect } from "react"
import { useConnection } from "../../features/connection"
import { ExecutionProvider } from "../../features/execution"
import { NamespaceProvider } from "../../features/namespace"
import { RepositorySelectionProvider } from "../../features/repositorySelection"
import { useTheme } from "../../features/theme"
import { queryClient } from "../../lib/queryClient"

/**
 * 接続設定とテーマは Provider の外の store に置く。静的書き出しの初回描画には
 * `localStorage` が無いため、`useHydrateStores` がマウント後に保存値へ合わせる。
 */
function useHydrateStores() {
  useEffect(() => {
    useTheme.getState().hydrate()
    useConnection.getState().hydrate()
  }, [])
}

/**
 * アプリ全体に掛けるプロバイダの置き場。
 *
 * 横断的な関心事を足すときはここに積む。リポジトリの一覧と選択
 * (`RepositorySelectionProvider`)は Namespace の選択を見に行くため、その内側に置く。
 * `QueryClientProvider` は、全プロバイダと画面が `useMutation` を使えるよう一番外側に置く。
 *
 * 書き込み操作の実行状態(`ExecutionProvider`)をここに置いているのは、画面遷移で
 * 状態を落とさないため。`app/layout.tsx` が全ページを包むので、ページの切り替えでは
 * このプロバイダは再マウントされない。
 */
export function AppProviders({ children }: { children: ReactNode }) {
  useHydrateStores()

  return (
    <QueryClientProvider client={queryClient}>
      <NamespaceProvider>
        <RepositorySelectionProvider>
          <ExecutionProvider>{children}</ExecutionProvider>
        </RepositorySelectionProvider>
      </NamespaceProvider>
    </QueryClientProvider>
  )
}
