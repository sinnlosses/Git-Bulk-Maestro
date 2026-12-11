"use client"

import { useCiRunPage } from "./hooks/useCiRunPage"
import { PresentationalCiRunPage } from "./PresentationalCiRunPage"

export function CiRunPage() {
  const state = useCiRunPage()

  return <PresentationalCiRunPage state={state} />
}
