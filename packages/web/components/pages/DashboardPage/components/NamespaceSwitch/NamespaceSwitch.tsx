"use client"

import { useRepositorySelectionPanel } from "../../../../layouts/RepositorySelectionPanel"
import { PresentationalNamespaceSwitch } from "./PresentationalNamespaceSwitch"

export function NamespaceSwitch() {
  const state = useRepositorySelectionPanel()

  return <PresentationalNamespaceSwitch state={state} />
}
