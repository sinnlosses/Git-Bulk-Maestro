"use client"

import { useDefaultBranchPage } from "./hooks/useDefaultBranchPage"
import { PresentationalDefaultBranchPage } from "./PresentationalDefaultBranchPage"

export function DefaultBranchPage() {
  const state = useDefaultBranchPage()

  return <PresentationalDefaultBranchPage state={state} />
}
