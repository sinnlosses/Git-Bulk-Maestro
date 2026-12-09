"use client"

import { Loader2Icon, RotateCwIcon } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useNamespaceSelect } from "./hooks/useNamespaceSelect"

/**
 * 対象 Namespace の選択。ダッシュボードを含むすべての画面の対象範囲に適用されるため、
 * 常駐する `AppHeader` に置く(`docs/design-mock.md`「画面をまたぐ仕掛け」)。
 *
 * 選べるのは1つ(単一選択の `Select`)。ラベルは接続中のプラットフォームの語
 * (`namespaceLabel`)を使い、ここでプラットフォームの分岐は書かない。
 */
export function NamespaceSelect() {
  const state = useNamespaceSelect()

  switch (state.status) {
    case "connection-required":
      return (
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          asChild
        >
          <Link href="/connection">接続設定が必要です</Link>
        </Button>
      )
    case "loading":
      return (
        <span className="flex items-center gap-1.5 px-2 text-sm text-muted-foreground">
          <Loader2Icon className="size-3.5 animate-spin" aria-hidden="true" />
          {state.label}を取得中…
        </span>
      )
    case "empty":
      return (
        <span className="px-2 text-sm text-muted-foreground">
          {state.label}がありません
        </span>
      )
    case "error":
      return (
        <div className="flex min-w-0 items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="truncate px-2 text-sm text-destructive">
                {state.label}の取得に失敗しました
              </span>
            </TooltipTrigger>
            <TooltipContent>{state.message}</TooltipContent>
          </Tooltip>
          <Button variant="outline" size="xs" onClick={state.onRetry}>
            <RotateCwIcon aria-hidden="true" />
            再試行
          </Button>
        </div>
      )
    case "ready":
      return (
        <Select
          value={state.selected?.path ?? ""}
          onValueChange={state.onSelect}
        >
          <SelectTrigger
            size="sm"
            className="h-8 max-w-full min-w-0 gap-2 border-transparent bg-transparent px-2 shadow-none hover:bg-accent dark:bg-transparent dark:hover:bg-accent md:min-w-56"
            aria-label={state.label}
          >
            <span className="hidden text-muted-foreground sm:inline">
              {state.label}
            </span>
            <SelectValue placeholder="選択してください" />
          </SelectTrigger>
          <SelectContent align="start">
            {state.namespaces.map((namespace) => (
              <SelectItem key={namespace.path} value={namespace.path}>
                {namespace.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )
  }
}
