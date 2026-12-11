"use client"

import { useDiffPage } from "./hooks/useDiffPage"
import { PresentationalDiffPage } from "./PresentationalDiffPage"

export function DiffPage() {
  const state = useDiffPage()

  return <PresentationalDiffPage state={state} />
}
