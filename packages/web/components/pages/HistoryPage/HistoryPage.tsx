"use client"

import { useHistoryPage } from "./hooks/useHistoryPage"
import { PresentationalHistoryPage } from "./PresentationalHistoryPage"

export function HistoryPage() {
  const state = useHistoryPage()

  return <PresentationalHistoryPage state={state} />
}
