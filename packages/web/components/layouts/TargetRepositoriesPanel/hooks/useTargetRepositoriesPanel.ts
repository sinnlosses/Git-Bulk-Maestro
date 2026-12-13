import { useEffect, useRef, useSyncExternalStore } from "react"
import { useRepositorySelection } from "../../../../features/repositorySelection"
import { useRepositorySelectionPanel } from "../../RepositorySelectionPanel"

const LG_QUERY = "(min-width: 1024px)"

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(LG_QUERY)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}

function useIsLg(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(LG_QUERY).matches,
    () => false,
  )
}

/**
 * 固定パネルの状態と表示可否を返す。表示中で一覧が揃っているパネルが外れるときだけ、
 * 「新規」を既知にする。
 */
export function useTargetRepositoriesPanel() {
  const state = useRepositorySelectionPanel()
  const visible = useIsLg()
  const { markKnown } = useRepositorySelection()
  const active =
    visible && state.status === "ready" && state.repositories.status === "ready"

  // 外れる時点で一覧が空になっていても、最後に揃っていた一覧で既知にする。
  const markKnownRef = useRef(markKnown)
  useEffect(() => {
    if (active) markKnownRef.current = markKnown
  })
  useEffect(() => {
    if (!active) return
    return () => markKnownRef.current()
  }, [active])

  return { state, visible }
}
