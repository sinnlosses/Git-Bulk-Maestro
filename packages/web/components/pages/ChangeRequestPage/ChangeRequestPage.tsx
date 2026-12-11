"use client"

import { useChangeRequestPage } from "./hooks/useChangeRequestPage"
import { PresentationalChangeRequestPage } from "./PresentationalChangeRequestPage"

export function ChangeRequestPage() {
  const state = useChangeRequestPage()

  return <PresentationalChangeRequestPage state={state} />
}
