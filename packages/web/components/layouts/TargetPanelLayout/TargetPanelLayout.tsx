import type { ReactNode } from "react"
import { TargetRepositoriesPanel } from "../TargetRepositoriesPanel"

/**
 * 見出しを全幅で上に出し、その下で本文と右の対象リポジトリの固定パネルを2列に並べる。
 * `lg` 未満では本文だけ。
 */
export function TargetPanelLayout({
  header,
  children,
}: {
  header: ReactNode
  children: ReactNode
}) {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      {header}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="flex min-w-0 flex-col gap-6">{children}</div>
        <TargetRepositoriesPanel />
      </div>
    </div>
  )
}
