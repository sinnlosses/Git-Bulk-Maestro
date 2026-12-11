import { ChevronRightIcon, SearchIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { ThemeToggleButton } from "../../../features/theme"
import { RepositorySelectionPanel } from "./components/RepositorySelectionPanel/RepositorySelectionPanel"
import type { HeaderLocation } from "./hooks/useAppHeader"

export interface PresentationalAppHeaderProps {
  /** 今いる画面。ナビに無い画面では出さない。 */
  location: HeaderLocation | undefined
  onOpenPalette: () => void
}

function Breadcrumb({ location }: { location: HeaderLocation }) {
  return (
    <nav aria-label="現在地" className="max-md:hidden">
      <ol className="flex items-center gap-1.5 text-sm">
        <li className="text-muted-foreground">{location.group}</li>
        <li aria-hidden="true">
          <ChevronRightIcon className="size-3.5 text-muted-foreground" />
        </li>
        <li className="font-medium" aria-current="page">
          {location.page}
        </li>
      </ol>
    </nav>
  )
}

export function PresentationalAppHeader({
  location,
  onOpenPalette,
}: PresentationalAppHeaderProps) {
  return (
    <header className="sticky top-0 z-30 flex h-12 flex-none items-center gap-2 border-b bg-background px-3 md:px-4">
      <SidebarTrigger className="-ml-1" aria-label="サイドバーを開閉" />
      <Separator
        orientation="vertical"
        className="mr-1 data-[orientation=vertical]:h-4"
      />

      <div className="flex min-w-0 flex-1 items-center gap-2">
        {location !== undefined && (
          <>
            <Breadcrumb location={location} />
            <Separator
              orientation="vertical"
              className="mx-1 data-[orientation=vertical]:h-4 max-md:hidden"
            />
          </>
        )}
        <RepositorySelectionPanel />
      </div>

      <div className="flex flex-none items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          className="gap-2 text-muted-foreground md:w-60 md:justify-start"
          onClick={onOpenPalette}
          aria-label="画面・操作を検索"
        >
          <SearchIcon aria-hidden="true" />
          <span className="hidden md:inline">画面・操作を検索</span>
          <Kbd className="ml-auto hidden md:inline-flex">⌘K</Kbd>
        </Button>
        <ThemeToggleButton />
      </div>
    </header>
  )
}
