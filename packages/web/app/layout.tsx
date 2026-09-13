import type { ReactNode } from "react"
import { AppLayout } from "../components/layouts/AppLayout"
import { AppProviders } from "../components/providers/AppProviders"
import { THEME_INIT_SCRIPT } from "../features/theme"
import "./globals.css"

export const metadata = {
  title: "Git Bulk Maestro",
  description: "GitHub / GitLab の複数リポジトリに対する一括操作ツール",
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja" suppressHydrationWarning>
      <head>
        {/** biome-ignore lint/security/noDangerouslySetInnerHtml: 初回描画前に保存済みテーマを適用し、ちらつきを防ぐ */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <AppProviders>
          <AppLayout>{children}</AppLayout>
        </AppProviders>
      </body>
    </html>
  )
}
