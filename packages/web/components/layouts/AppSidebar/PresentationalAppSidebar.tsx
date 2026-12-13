import { PlugIcon } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"
import type { useAppSidebar } from "./hooks/useAppSidebar"

export interface PresentationalAppSidebarProps
  extends ReturnType<typeof useAppSidebar> {}

export function PresentationalAppSidebar({
  brandName,
  groups,
  connection,
  connectionLines,
  connectionActive,
}: PresentationalAppSidebarProps) {
  const connected = connection.status === "connected"

  return (
    <Sidebar collapsible="icon" aria-label="メインナビゲーション">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild tooltip={brandName}>
              <Link href="/">
                <span className="flex aspect-square size-8 items-center justify-center rounded-md bg-white">
                  <Image
                    src="/logo.png"
                    alt=""
                    aria-hidden="true"
                    width={128}
                    height={128}
                    unoptimized
                    className="size-7"
                  />
                </span>
                <span className="truncate font-semibold text-sidebar-accent-foreground">
                  {brandName}
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel className="text-muted-foreground">
              {group.label}
            </SidebarGroupLabel>
            <SidebarMenu>
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <SidebarMenuItem key={item.key}>
                    <SidebarMenuButton
                      asChild
                      isActive={item.active}
                      tooltip={item.label}
                    >
                      <Link
                        href={item.href}
                        aria-current={item.active ? "page" : undefined}
                      >
                        <Icon
                          aria-hidden="true"
                          className={cn(item.active && "text-primary")}
                        />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              asChild
              isActive={connectionActive}
              tooltip={`${connectionLines.title}: ${connectionLines.detail}`}
            >
              <Link href="/connection">
                <span className="relative flex aspect-square size-8 items-center justify-center rounded-md border bg-background text-muted-foreground">
                  <PlugIcon className="size-4" aria-hidden="true" />
                  <span
                    className={cn(
                      "absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-sidebar",
                      connected ? "bg-success" : "bg-muted-foreground",
                    )}
                    aria-hidden="true"
                  />
                </span>
                <span className="grid min-w-0 flex-1 text-left leading-tight">
                  <span className="truncate text-sm font-medium text-sidebar-accent-foreground">
                    {connectionLines.title}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {connectionLines.detail}
                  </span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
