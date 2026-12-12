import {
  CircleAlertIcon,
  FolderOpenIcon,
  ListChecksIcon,
  RotateCwIcon,
} from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"

/** `ready` 以外の `BulkReadState` をそのまま渡せる。 */
type PlaceholderState =
  | { status: "idle" | "loading" | "empty" }
  | { status: "error"; message: string }

type IdleContent =
  | {
      /** 例: 「作られるタグ」。何の一覧が出るかを言う。 */
      subject: string
    }
  | {
      /** 既定の案内の代わりに出す、独自の案内。 */
      idle: ReactNode
    }

export type PreviewPlaceholderProps = PlaceholderState &
  IdleContent & { onRetry: () => void }

/** プレビューの枠の中身のうち、一覧が出る前と出せないときの表示。 */
export function PreviewPlaceholder(props: PreviewPlaceholderProps) {
  switch (props.status) {
    case "idle":
      if ("idle" in props) {
        return props.idle
      }
      return (
        <Empty className="py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ListChecksIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>まだプレビューがありません</EmptyTitle>
            <EmptyDescription>
              上で条件を決めて「プレビューを作成」を押すと、リポジトリごとの
              {props.subject}
              と事前チェックの結果がここに並びます。実行は一覧を確かめてからです。
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )
    case "loading":
      return (
        <div className="flex flex-col" role="status" aria-live="polite">
          <span className="sr-only">取得中…</span>
          {Array.from({ length: 6 }, (_, index) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: 並びが変わらない待ち表示の行
              key={index}
              className="grid grid-cols-[2fr_1fr_1fr_1.5fr] items-center gap-6 border-b px-4 py-3.5 last:border-0"
            >
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-5 w-1/2 rounded-full" />
            </div>
          ))}
        </div>
      )
    case "error":
      return (
        <Empty className="py-12">
          <EmptyHeader>
            <EmptyMedia
              variant="icon"
              className="bg-destructive/10 text-destructive"
            >
              <CircleAlertIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>プレビューの取得に失敗しました</EmptyTitle>
            <EmptyDescription>{props.message}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" size="sm" onClick={props.onRetry}>
              <RotateCwIcon aria-hidden="true" />
              再試行
            </Button>
          </EmptyContent>
        </Empty>
      )
    case "empty":
      return (
        <Empty className="py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderOpenIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>リポジトリがありません</EmptyTitle>
            <EmptyDescription>
              選択中の Namespace
              に、操作できるリポジトリが見つかりませんでした。
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )
  }
}
