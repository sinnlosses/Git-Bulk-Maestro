import type { ReactNode } from "react"
import { TargetRepositoriesPanel } from "../TargetRepositoriesPanel"
import { TargetRepositoriesSummary } from "../TargetRepositoriesSummary"

/**
 * 見出しを全幅で上に出し、その下で本文と右の対象リポジトリの固定パネルを2列に並べる。
 * `lg` 未満では固定パネルの代わりに、見出しの下へ対象の要約を出す。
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
      <TargetRepositoriesSummary />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="flex min-w-0 flex-col gap-6">{children}</div>
        <TargetRepositoriesPanel />
      </div>
    </div>
  )
}
