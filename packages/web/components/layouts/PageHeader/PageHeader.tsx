import type { ReactNode } from "react"

export interface PageHeaderProps {
  title: ReactNode
  lead: ReactNode
}

/** 画面の見出しと、その画面で何をするかの1〜2文の説明。 */
export function PageHeader({ title, lead }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="max-w-3xl text-sm text-muted-foreground">{lead}</p>
    </div>
  )
}
