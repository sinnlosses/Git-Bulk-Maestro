import { QueryClient } from "@tanstack/react-query"

/** アプリ全体で共有する QueryClient。再試行・再取得はせず、使い終えた結果を残さない。 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      gcTime: 0,
      networkMode: "always",
    },
    mutations: { retry: false, gcTime: 0, networkMode: "always" },
  },
})
