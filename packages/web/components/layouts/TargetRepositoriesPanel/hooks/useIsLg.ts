import { useSyncExternalStore } from "react"

const LG_QUERY = "(min-width: 1024px)"

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(LG_QUERY)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}

/** 固定パネルが出る幅(`lg` 以上)か。 */
export function useIsLg(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(LG_QUERY).matches,
    () => false,
  )
}
