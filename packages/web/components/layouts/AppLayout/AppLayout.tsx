import { type ReactNode, Suspense } from "react"
import { TooltipProvider } from "@/components/ui/tooltip"
import { AppHeader } from "../AppHeader"
import { AppLoading } from "../AppLoading"
import { AppSidebar } from "../AppSidebar"
import { ExecutionProgress } from "../ExecutionProgress"

export interface AppLayoutProps {
  children: ReactNode
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-screen flex-col bg-background text-foreground">
        <AppHeader />
        <div className="flex min-h-0 flex-1">
          <AppSidebar />
          <main className="min-w-0 flex-1 overflow-y-auto px-4 py-5 md:px-7 md:py-6">
            <Suspense fallback={<AppLoading />}>{children}</Suspense>
          </main>
        </div>
        {/* 実行の進行状況はどの画面にいても見えるよう、画面の隅に常駐させる */}
        <ExecutionProgress />
      </div>
    </TooltipProvider>
  )
}
