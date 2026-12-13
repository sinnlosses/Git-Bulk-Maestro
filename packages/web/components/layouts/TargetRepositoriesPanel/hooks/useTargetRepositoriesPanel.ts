import { useEffect } from "react"
import {
  useMarkKnownOnLeave,
  useRepositorySelection,
} from "../../../../features/repositorySelection"
import { useRepositorySelectionPanel } from "../../RepositorySelectionPanel"
import { useIsLg } from "./useIsLg"

/**
 * 固定パネルの状態と表示可否を返す。表示中で一覧が揃っているパネルが外れるときだけ、
 * 「新規」を既知にする。
 */
export function useTargetRepositoriesPanel() {
  const state = useRepositorySelectionPanel()
  const visible = useIsLg()
  const { setPanelView } = useRepositorySelection()
  useEffect(() => {
    if (!visible) return
    return () => setPanelView("repositories")
  }, [visible, setPanelView])
  useMarkKnownOnLeave(
    visible &&
      state.status === "ready" &&
      state.repositories.status === "ready",
  )

  return { state, visible }
}
