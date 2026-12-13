"use client"

import { useIsMobile } from "@/hooks/use-mobile"
import { useRepositorySelectionPanel } from "./hooks/useRepositorySelectionPanel"
import { PresentationalRepositorySelectionPanel } from "./PresentationalRepositorySelectionPanel"

export function RepositorySelectionPanel() {
  const state = useRepositorySelectionPanel()
  const compact = useIsMobile()

  return (
    <PresentationalRepositorySelectionPanel state={state} compact={compact} />
  )
}
