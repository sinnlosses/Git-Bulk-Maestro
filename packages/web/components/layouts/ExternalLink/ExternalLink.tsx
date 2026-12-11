import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export interface ExternalLinkProps {
  href: string
  children: ReactNode
  /** 書体と大きさ、行の中での折り返しなど。リンクの下線とフォーカスの輪はここで足さない。 */
  className?: string | undefined
  /** `false` で下線を出さない。ピルをリンクにするときに使う。 */
  underline?: boolean
}

/** プラットフォーム上のページへのリンク。新しいタブで開き、表示はここだけが持つ。 */
export function ExternalLink({
  href,
  children,
  className,
  underline = true,
}: ExternalLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
        underline &&
          "underline decoration-border underline-offset-4 hover:decoration-foreground",
        className,
      )}
    >
      {children}
    </a>
  )
}
