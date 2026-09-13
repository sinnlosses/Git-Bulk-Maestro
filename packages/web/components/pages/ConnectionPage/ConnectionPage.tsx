"use client"

import { useConnectionPage } from "./hooks/useConnectionPage"
import { PresentationalConnectionPage } from "./PresentationalConnectionPage"

export function ConnectionPage() {
  const page = useConnectionPage()

  return <PresentationalConnectionPage {...page} />
}
