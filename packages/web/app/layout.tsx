import { Noto_Sans_JP } from "next/font/google"
import type { ReactNode } from "react"
import { AppLayout } from "../components/layouts/AppLayout"
import { AppProviders } from "../components/providers/AppProviders"
import { THEME_INIT_SCRIPT } from "../features/theme"
import "./globals.css"

// ビルド時にセルフホストされるので、画面を開くたびに外部へ出ることはない。
// 和文の字形は unicode-range で分割された別ファイルになり、必要になった時点で読まれる。
const notoSansJp = Noto_Sans_JP({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-noto-sans-jp",
})

export const metadata = {
  title: "Git Bulk Maestro",
  description: "GitHub / GitLab の複数リポジトリに対する一括操作ツール",
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja" className={notoSansJp.variable} suppressHydrationWarning>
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
