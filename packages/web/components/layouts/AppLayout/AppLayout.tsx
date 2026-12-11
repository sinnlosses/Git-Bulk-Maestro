import { type ReactNode, Suspense } from "react"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { TooltipProvider } from "@/components/ui/tooltip"
import { AppHeader } from "../AppHeader"
import { AppLoading } from "../AppLoading"
import { AppSidebar } from "../AppSidebar"
import { ConfirmationDialog } from "../ConfirmationDialog"
import { ExecutionProgress } from "../ExecutionProgress"

export interface AppLayoutProps {
  children: ReactNode
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <TooltipProvider delayDuration={300}>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset className="min-w-0">
          <AppHeader />
          <main className="flex-1 px-4 pt-6 pb-10 md:px-8 md:pt-8">
            <Suspense fallback={<AppLoading />}>{children}</Suspense>
          </main>
          {/* 実行の進行状況はどの画面にいても見えるよう常駐させる。狭い画面では本文の末尾に置いた sticky で、末尾に重ならない */}
          <ExecutionProgress />
          <ConfirmationDialog />
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}
