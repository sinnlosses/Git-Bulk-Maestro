"use client"

import { useDashboardPage } from "./hooks/useDashboardPage"
import { PresentationalDashboardPage } from "./PresentationalDashboardPage"

export function DashboardPage() {
  const state = useDashboardPage()

  return <PresentationalDashboardPage state={state} />
}
