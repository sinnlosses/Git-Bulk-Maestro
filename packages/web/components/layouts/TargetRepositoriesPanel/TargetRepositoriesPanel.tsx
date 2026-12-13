"use client"

import { useTargetRepositoriesPanel } from "./hooks/useTargetRepositoriesPanel"
import { PresentationalTargetRepositoriesPanel } from "./PresentationalTargetRepositoriesPanel"

export function TargetRepositoriesPanel() {
  const { state, visible } = useTargetRepositoriesPanel()

  if (!visible) return null
  return <PresentationalTargetRepositoriesPanel state={state} />
}
