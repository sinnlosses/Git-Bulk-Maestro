import { type ReactNode, Suspense } from "react"
import { AppHeader } from "../AppHeader"
import { AppLoading } from "../AppLoading"
import { AppSidebar } from "../AppSidebar"
import { ExecutionProgress } from "../ExecutionProgress"
import styles from "./AppLayout.module.css"

export interface AppLayoutProps {
  children: ReactNode
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <div className={styles.shell}>
      <AppHeader />
      <div className={styles.body}>
        <AppSidebar />
        <main className={styles.main}>
          <Suspense fallback={<AppLoading />}>{children}</Suspense>
        </main>
      </div>
      {/* 実行の進行状況はどの画面にいても見えるよう、画面の隅に常駐させる */}
      <ExecutionProgress />
    </div>
  )
}
