"use client"

import { useSearchPage } from "./hooks/useSearchPage"
import { PresentationalSearchPage } from "./PresentationalSearchPage"

export function SearchPage() {
  const state = useSearchPage()

  return <PresentationalSearchPage state={state} />
}
