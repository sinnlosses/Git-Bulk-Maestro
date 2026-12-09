import { Geist, Geist_Mono, Noto_Sans_JP } from "next/font/google"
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

// 欧文と数字は Geist、タグ名・ブランチ名・パスは Geist Mono で組む。和文は Noto Sans JP に落ちる。
const geist = Geist({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-geist",
})

const geistMono = Geist_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-geist-mono",
})

export const metadata = {
  title: "Git Bulk Maestro",
  description: "GitHub / GitLab の複数リポジトリに対する一括操作ツール",
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="ja"
      className={`${geist.variable} ${geistMono.variable} ${notoSansJp.variable}`}
      suppressHydrationWarning
    >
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
