"use client"

import { useBranchCreatePage } from "./hooks/useBranchCreatePage"
import { PresentationalBranchCreatePage } from "./PresentationalBranchCreatePage"

export function BranchCreatePage() {
  const state = useBranchCreatePage()

  return <PresentationalBranchCreatePage state={state} />
}
