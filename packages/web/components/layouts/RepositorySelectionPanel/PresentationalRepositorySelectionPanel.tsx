import {
  CheckIcon,
  ChevronsUpDownIcon,
  FolderIcon,
  Loader2Icon,
  RotateCwIcon,
  SearchIcon,
} from "lucide-react"
import { useId } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { NewBadge } from "../NewBadge"
import type {
  PanelNamespace,
  PanelRepositories,
  RepositorySelectionPanelState,
} from "./hooks/useRepositorySelectionPanel"

type ReadyState = Extract<RepositorySelectionPanelState, { status: "ready" }>

export function NamespaceListNotice({
  state,
}: {
  state: Extract<
    RepositorySelectionPanelState,
    { status: "loading" | "error" | "empty" }
  >
}) {
  switch (state.status) {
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
  }
}

export function NamespaceView({ state }: { state: ReadyState }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="relative">
        <SearchIcon
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={state.namespaceQuery}
          onChange={(event) => state.onChangeNamespaceQuery(event.target.value)}
          placeholder={`${state.label}を検索`}
          aria-label={`${state.label}を検索`}
          className="pl-9"
          autoFocus
        />
      </div>
      <ul className="flex max-h-64 min-h-0 flex-col overflow-y-auto">
        {state.namespaces.map((item: PanelNamespace) => (
          <li key={item.path}>
            <button
              type="button"
              className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent"
              aria-current={item.current ? "true" : undefined}
              onClick={() => state.onSelectNamespace(item.path)}
            >
              <CheckIcon
                className={cn(
                  "size-4 flex-none text-primary",
                  !item.current && "invisible",
                )}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 truncate font-mono text-[13px]">
                {item.label}
              </span>
              <span className="flex-none text-xs text-muted-foreground">
                {item.note}
              </span>
            </button>
          </li>
        ))}
        {state.namespaces.length === 0 && (
          <li className="px-2 py-3 text-sm text-muted-foreground">
            一致する{state.label}がありません
          </li>
        )}
      </ul>
      <p className="px-1 text-xs text-muted-foreground">
        {state.label}を切り替えると、表示中のプレビューは破棄されます。選択は
        {state.label}ごとに記憶され、戻ると前回の選択が復元されます。
      </p>
    </div>
  )
}

function RepositoryList({
  repositories,
}: {
  repositories: Extract<PanelRepositories, { status: "ready" }>
}) {
  const idPrefix = useId()
  if (repositories.rows.length === 0) {
    return (
      <p className="px-4 py-6 text-center text-sm text-muted-foreground">
        一致するリポジトリがありません
      </p>
    )
  }
  return (
    <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {repositories.rows.map((row) => {
        const id = `${idPrefix}-${row.path}`
        return (
          <li key={row.path}>
            <label
              htmlFor={id}
              className="flex cursor-pointer items-center gap-3 px-4 py-2 text-sm hover:bg-accent/60"
            >
              <Checkbox
                id={id}
                checked={row.selected}
                onCheckedChange={() => repositories.onToggle(row.path)}
              />
              <span
                className={cn(
                  "min-w-0 flex-1 truncate font-mono text-[13px]",
                  !row.selected && "text-muted-foreground",
                )}
              >
                {row.name}
              </span>
              {row.isNew && <NewBadge />}
              <span className="flex-none font-mono text-xs text-muted-foreground">
                {row.defaultBranch ?? "—"}
              </span>
            </label>
          </li>
        )
      })}
    </ul>
  )
}

function RepositoryView({
  state,
  hideSummary,
  filterId,
}: {
  state: ReadyState
  hideSummary: boolean
  filterId: string | undefined
}) {
  const { repositories } = state

  if (repositories.status === "loading") {
    return (
      <p className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
        リポジトリを取得中…
      </p>
    )
  }
  if (repositories.status === "error") {
    return (
      <div className="flex flex-col items-start gap-2 px-4 py-4 text-sm">
        <p className="text-destructive">
          リポジトリ一覧の取得に失敗しました: {repositories.message}
        </p>
        <Button variant="outline" size="sm" onClick={repositories.onRetry}>
          <RotateCwIcon aria-hidden="true" />
          再試行
        </Button>
      </div>
    )
  }

  const { selectedCount, total } = repositories
  const checked =
    selectedCount === 0
      ? false
      : selectedCount === total
        ? true
        : ("indeterminate" as const)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-4 pb-2">
        <div className="relative">
          <SearchIcon
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id={filterId}
            value={state.repositoryQuery}
            onChange={(event) =>
              state.onChangeRepositoryQuery(event.target.value)
            }
            placeholder="リポジトリ名で絞り込む"
            aria-label="リポジトリ名で絞り込む"
            className="pl-9"
          />
        </div>
      </div>
      <div className="flex items-center gap-3 border-y px-4 py-2 text-sm">
        <Checkbox
          checked={checked}
          onCheckedChange={() =>
            selectedCount === total
              ? repositories.onDeselectVisible()
              : repositories.onSelectVisible()
          }
          aria-label="表示中のリポジトリをすべて選択または解除"
        />
        <span
          className={cn("flex-1 tabular-nums", hideSummary && "sr-only")}
          aria-live="polite"
        >
          <span className="font-semibold">{selectedCount}</span>
          <span className="text-muted-foreground"> / {total}</span> を選択
        </span>
        <Button
          variant="ghost"
          size="xs"
          onClick={repositories.onSelectVisible}
        >
          すべて選択
        </Button>
        <Button
          variant="ghost"
          size="xs"
          onClick={repositories.onDeselectVisible}
        >
          すべて解除
        </Button>
      </div>
      <RepositoryList repositories={repositories} />
    </div>
  )
}

/**
 * Namespace の切替・絞り込み・チェックの一覧。`onDone` を渡すと「完了」を出す。
 * `hideSummary` は「n / m を選択」を画面から隠す(読み上げには残す)。
 * `filterId` は「リポジトリ名で絞り込む」の欄の `id`(外から `focus()` するときに渡す)。
 */
export function PanelBody({
  state,
  onDone,
  hideSummary = false,
  filterId,
}: {
  state: ReadyState
  onDone?: () => void
  hideSummary?: boolean
  filterId?: string
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex flex-col gap-1 px-4">
        <span className="text-xs font-medium text-muted-foreground">
          {state.label}
        </span>
        <Button
          variant="outline"
          className="h-9 justify-between font-mono text-[13px] font-normal"
          aria-label={`${state.label}を切り替える`}
          aria-expanded={state.view === "namespaces"}
          onClick={() =>
            state.onChangeView(
              state.view === "namespaces" ? "repositories" : "namespaces",
            )
          }
        >
          <span className="flex min-w-0 items-center gap-2">
            <FolderIcon
              className="size-4 flex-none text-muted-foreground"
              aria-hidden="true"
            />
            <span className="truncate">
              {state.namespace?.label ?? "選択してください"}
            </span>
          </span>
          <ChevronsUpDownIcon
            className="size-4 text-muted-foreground"
            aria-hidden="true"
          />
        </Button>
      </div>
      {state.view === "namespaces" ? (
        <div className="px-4">
          <NamespaceView state={state} />
        </div>
      ) : state.namespace === undefined ? (
        <p className="px-4 py-3 text-sm text-muted-foreground">
          {state.label}を選ぶと、リポジトリを選択できます。
        </p>
      ) : (
        <RepositoryView
          state={state}
          hideSummary={hideSummary}
          filterId={filterId}
        />
      )}
      <div className="flex items-center gap-3 border-t px-4 py-3">
        <p className="flex-1 text-xs text-muted-foreground">
          選択はすべての画面に効き、このブラウザに{state.label}
          ごとに記憶されます。
        </p>
        {onDone !== undefined && (
          <Button size="sm" onClick={onDone}>
            完了
          </Button>
        )}
      </div>
    </div>
  )
}
