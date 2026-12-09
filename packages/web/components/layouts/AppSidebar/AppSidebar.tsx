"use client"

import { useAppSidebar } from "./hooks/useAppSidebar"
import { PresentationalAppSidebar } from "./PresentationalAppSidebar"

export function AppSidebar() {
  const sidebar = useAppSidebar()
  return <PresentationalAppSidebar {...sidebar} />
}
