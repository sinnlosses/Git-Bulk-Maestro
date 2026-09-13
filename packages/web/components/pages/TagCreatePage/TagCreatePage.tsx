"use client"

import { useTagCreatePage } from "./hooks/useTagCreatePage"
import { PresentationalTagCreatePage } from "./PresentationalTagCreatePage"

export function TagCreatePage() {
  const state = useTagCreatePage()

  return <PresentationalTagCreatePage state={state} />
}
