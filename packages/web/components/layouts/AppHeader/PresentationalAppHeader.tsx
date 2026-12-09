import { SearchIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { ThemeToggleButton } from "../../../features/theme"
import { NamespaceSelect } from "./components/NamespaceSelect/NamespaceSelect"
import type { useAppHeader } from "./hooks/useAppHeader"

export interface PresentationalAppHeaderProps
  extends ReturnType<typeof useAppHeader> {
  onOpenPalette: () => void
}

export function PresentationalAppHeader({
  brandName,
  logoMark,
  connection,
  connectionText,
  onOpenPalette,
}: PresentationalAppHeaderProps) {
  return (
    <header className="flex h-12 flex-none items-center gap-3 border-b bg-background px-3.5">
      <div className="flex min-w-0 items-center gap-2">
        <span
          className="inline-flex size-[22px] flex-none items-center justify-center rounded-md bg-primary font-mono text-[13px] leading-none font-bold text-primary-foreground"
          aria-hidden="true"
        >
          {logoMark}
        </span>
        <span className="hidden text-sm font-semibold whitespace-nowrap sm:inline">
          {brandName}
        </span>
      </div>

      <div className="flex min-w-0 flex-1 items-center md:pl-4">
        <NamespaceSelect />
      </div>

      <div className="flex flex-none items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="text-muted-foreground"
          onClick={onOpenPalette}
        >
          <SearchIcon aria-hidden="true" />
          <span className="hidden md:inline">画面・操作を検索</span>
          <kbd className="hidden rounded border bg-muted px-1.5 font-mono text-[10px] md:inline">
            ⌘K
          </kbd>
        </Button>

        <div className="hidden items-center gap-1.5 text-xs text-muted-foreground md:flex">
          <span
            className={cn(
              "size-2 rounded-full",
              connection.status === "connected"
                ? "bg-success"
                : "bg-muted-foreground",
            )}
            aria-hidden="true"
          />
          {connectionText}
        </div>

        <ThemeToggleButton />
      </div>
    </header>
  )
}
