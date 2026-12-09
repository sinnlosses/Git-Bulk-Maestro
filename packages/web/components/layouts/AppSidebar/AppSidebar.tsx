"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { isNavItemActive, NAV_GROUPS } from "../../../lib/navGroups"

export function AppSidebar() {
  const pathname = usePathname()

  return (
    <nav
      className="flex w-14 flex-none flex-col gap-0.5 overflow-y-auto border-r bg-background px-2 py-4 md:w-56 md:px-2.5"
      aria-label="メインナビゲーション"
    >
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="flex flex-col gap-0.5">
          <div className="hidden px-2.5 pt-2 pb-1 text-[10.5px] font-semibold tracking-widest text-muted-foreground md:block">
            {group.label}
          </div>
          {group.items.map((item) => {
            const active = isNavItemActive(pathname, item.href)
            const Icon = item.icon
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                title={item.label}
                className={cn(
                  "flex items-center justify-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground md:justify-start",
                  active && "bg-accent font-medium text-foreground",
                )}
              >
                <Icon
                  className={cn("size-4 flex-none", active && "text-primary")}
                  aria-hidden="true"
                />
                <span className="hidden truncate md:inline">{item.label}</span>
              </Link>
            )
          })}
        </div>
      ))}
    </nav>
  )
}
