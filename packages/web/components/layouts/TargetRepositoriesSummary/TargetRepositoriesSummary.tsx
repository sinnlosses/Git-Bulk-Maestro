"use client"

import { useRepositorySelectionPanel } from "../RepositorySelectionPanel"
import { PresentationalTargetRepositoriesSummary } from "./PresentationalTargetRepositoriesSummary"

export function TargetRepositoriesSummary() {
  const state = useRepositorySelectionPanel()

  return <PresentationalTargetRepositoriesSummary state={state} />
}
