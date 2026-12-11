import { Badge } from "@/components/ui/badge"

/** 前回の選択以降に増えたリポジトリの印。`children` で「新規 1」のように件数を添える。 */
export function NewBadge({ children = "新規" }: { children?: string }) {
  return (
    <Badge variant="outline" className="px-1.5 py-0 text-[11px] leading-4">
      {children}
    </Badge>
  )
}
