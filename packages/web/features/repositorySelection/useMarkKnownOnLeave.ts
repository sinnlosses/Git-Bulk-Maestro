"use client"

import { useEffect, useRef } from "react"
import { useRepositorySelection } from "./useRepositorySelection"

/**
 * `active` が真だった面が外れるときに、「新規」を既知にする。
 * 外れる時点で一覧が空になっていても、最後に揃っていた一覧で既知にする。
 */
export function useMarkKnownOnLeave(active: boolean): void {
  const { markKnown } = useRepositorySelection()
  const markKnownRef = useRef(markKnown)
  useEffect(() => {
    if (active) markKnownRef.current = markKnown
  })
  useEffect(() => {
    if (!active) return
    return () => markKnownRef.current()
  }, [active])
}
