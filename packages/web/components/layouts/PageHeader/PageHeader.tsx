import type { ReactNode } from "react"

export interface PageHeaderProps {
  title: ReactNode
  /** 画面で何をするかの1〜2文。見出しから分かるなら省く。 */
  lead?: ReactNode
  /** 見出しの右に並べる、画面全体にかかる操作(再同期など)。 */
  actions?: ReactNode
}

/** 画面の見出しと、必要なときだけ添える説明。 */
export function PageHeader({ title, lead, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="flex min-w-0 flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">
          {title}
        </h1>
        {lead !== undefined && (
          <p className="max-w-[72ch] text-sm leading-relaxed text-muted-foreground">
            {lead}
          </p>
        )}
      </div>
      {actions !== undefined && (
        <div className="flex flex-none items-center gap-2">{actions}</div>
      )}
    </div>
  )
}
