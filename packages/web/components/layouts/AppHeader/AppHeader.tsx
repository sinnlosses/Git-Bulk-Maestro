"use client"

import { CommandPalette } from "./components/CommandPalette/CommandPalette"
import { useCommandPalette } from "./components/CommandPalette/hooks/useCommandPalette"
import { useAppHeader } from "./hooks/useAppHeader"
import { PresentationalAppHeader } from "./PresentationalAppHeader"

export function AppHeader() {
  const palette = useCommandPalette()
  const { location } = useAppHeader()

  return (
    <>
      <PresentationalAppHeader
        location={location}
        onOpenPalette={palette.openPalette}
      />
      <CommandPalette palette={palette} />
    </>
  )
}
